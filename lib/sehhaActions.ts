"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { SESSION_COOKIE, sessionUser } from "./auth";
import { canUseSection } from "./adminRoles";
import { logActivity } from "./activity";
import { updateSettings } from "./db";
import { defaultLocale, isLocale, localePath } from "./i18n";
import { riyadhDate } from "./financeMetrics";
import {
  changeSehha,
  checkSehhaInput,
  newSehhaId,
  sehhaRole,
  SEHHA_EDITABLE,
  SEHHA_STATUSES,
  STAFF_DAYS,
  type SehhaField,
  type SehhaInput,
  type SehhaRequest,
  type SehhaStatus,
} from "./sehha";
import { randomBytes } from "node:crypto";

// Control Panel → طلبات منصة صحة, the supervisor's link and the staff link.

const SECTION = "/sehha";

/** Who's acting: the private link's key decides, else the control panel session. */
async function who(key: string | undefined): Promise<"supervisor" | "staff" | "admin" | null> {
  if (key) return sehhaRole(key);
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  return user && canUseSection(user, SECTION) ? "admin" : null;
}

const done = () => {
  revalidatePath("/[locale]/sehha/[key]", "page");
  revalidatePath("/[locale]/admin/sehha", "page");
};

export type SehhaSaveResult = { ok: true } | { ok: false; error: SehhaField | "locked" | "server" };

/** A new request, or a change to one (the staff only while it's open and recent). */
export async function saveSehhaRequestAction(input: SehhaInput & { key?: string; id?: string }): Promise<SehhaSaveResult> {
  const role = await who(input.key);
  if (!role) return { ok: false, error: "server" };
  const today = riyadhDate();
  const checked = checkSehhaInput(input, today);
  if (!checked.ok) return { ok: false, error: checked.field };
  const at = new Date().toISOString();
  const by = checked.value.enteredBy;
  try {
    const result = await changeSehha<SehhaSaveResult>((file) => {
      if (!input.id) {
        const request: SehhaRequest = { id: newSehhaId(), createdAt: at, status: "new", history: [{ at, by, status: "new" }], ...checked.value };
        return { next: { requests: [...file.requests, request] }, result: { ok: true } };
      }
      const found = file.requests.find((r) => r.id === input.id);
      if (!found) return { next: null, result: { ok: false, error: "server" } };
      const recent = Date.now() - Date.parse(found.createdAt) < STAFF_DAYS * 86_400_000;
      if (role === "staff" && (!SEHHA_EDITABLE.includes(found.status) || !recent)) return { next: null, result: { ok: false, error: "locked" } };
      // A request sent back for a fix goes back to "new" once the staff correct it.
      const status: SehhaStatus = role === "staff" && found.status === "fix" ? "new" : found.status;
      const next: SehhaRequest = {
        ...found,
        ...checked.value,
        // Who first entered it stays; the edit is recorded in the history.
        enteredBy: found.enteredBy,
        status,
        updatedAt: at,
        history: [...found.history, { at, by, edit: true, ...(status !== found.status ? { status } : {}) }],
      };
      // Optional fields cleared in the form are removed.
      for (const k of ["fileNo", "profession", "employer", "leaveTo", "notes"] as const) if (!(k in checked.value)) delete next[k];
      return { next: { requests: file.requests.map((r) => (r.id === found.id ? next : r)) }, result: { ok: true } };
    });
    if (result.ok && role !== "staff") await logActivity(role === "admin" ? await adminUser() : "supervisor", SECTION, input.id ? "update" : "create", undefined);
    done();
    return result;
  } catch (error) {
    console.error("Sehha request not saved:", error);
    return { ok: false, error: "server" };
  }
}

async function adminUser() {
  return sessionUser(cookies().get(SESSION_COOKIE)?.value);
}

/** Supervisor / control panel: a request's status, with an optional note. */
export async function setSehhaStatusAction(input: { key?: string; id: string; status: string; note?: string; by?: string }): Promise<{ ok: boolean }> {
  const role = await who(input.key);
  if (role !== "supervisor" && role !== "admin") return { ok: false };
  const status = SEHHA_STATUSES.find((s) => s === input.status);
  if (!status) return { ok: false };
  const note = String(input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || undefined;
  const by = String(input.by ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || (role === "admin" ? "لوحة التحكم" : "المشرف");
  const at = new Date().toISOString();
  const ok = await changeSehha((file) => {
    const found = file.requests.find((r) => r.id === input.id);
    if (!found || (found.status === status && !note)) return { next: null, result: Boolean(found) };
    const next = { ...found, status, updatedAt: at, history: [...found.history, { at, by, status, ...(note ? { note } : {}) }] };
    return { next: { requests: file.requests.map((r) => (r.id === found.id ? next : r)) }, result: true };
  }).catch(() => false);
  if (ok) {
    await logActivity(role === "admin" ? await adminUser() : "supervisor", SECTION, "update", undefined);
    done();
  }
  return { ok };
}

/** Supervisor / control panel: removes a request for good. */
export async function deleteSehhaRequestAction(input: { key?: string; id: string }): Promise<{ ok: boolean }> {
  const role = await who(input.key);
  if (role !== "supervisor" && role !== "admin") return { ok: false };
  const ok = await changeSehha((file) => {
    if (!file.requests.some((r) => r.id === input.id)) return { next: null, result: false };
    return { next: { requests: file.requests.filter((r) => r.id !== input.id) }, result: true };
  }).catch(() => false);
  if (ok) {
    await logActivity(role === "admin" ? await adminUser() : "supervisor", SECTION, "delete", undefined);
    done();
  }
  return { ok };
}

/** Control panel: creates (or replaces, revoking the old one) the staff link. */
export async function generateSehhaKeyAction(form: FormData) {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !canUseSection(user, SECTION)) throw new Error("Unauthorized");
  await updateSettings({ sehhaKey: randomBytes(24).toString("base64url") });
  await logActivity(user, SECTION, "link", undefined);
  done();
  const locale = String(form.get("locale") ?? "");
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, "/admin/sehha?saved=link"));
}
