"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { SESSION_COOKIE, sessionUser } from "./auth";
import { canUseSection } from "./adminRoles";
import { logActivity } from "./activity";
import { getSettings, updateSettings } from "./db";
import { defaultLocale, isLocale, localePath } from "./i18n";
import { riyadhDate } from "./financeMetrics";
import {
  branchOfTab,
  changeSehha,
  checkSehhaInput,
  cleanNationalId,
  newSehhaId,
  readSehha,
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
import { parseCsv, readAllSheets } from "./spreadsheet";
import { correctFromCsv } from "./sehhaCsv";
import { importSheets } from "./sehhaImport";

// Control Panel → طلبات منصة صحة, the supervisor's link and the staff link.

const SECTION = "/sehha";

/** Who's acting: the private link's key decides, else the control panel session. */
async function who(key: string | undefined): Promise<"supervisor" | "staff" | "admin" | null> {
  if (key) return sehhaRole(key);
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  return user && canUseSection(user, SECTION) ? "admin" : null;
}

type Actor = "supervisor" | "staff" | "admin";
/**
 * The old spreadsheet's records are the control panel's: the private links neither see nor change
 * them, unless the control panel shows them there.
 */
const seesOld = async (role: Actor) => {
  if (role === "admin") return true;
  const settings = await getSettings();
  return (role === "supervisor" ? settings.sehhaOldForSupervisor : settings.sehhaOldForStaff) === true;
};

const done = () => {
  revalidatePath("/[locale]/sehha/[key]", "page");
  revalidatePath("/[locale]/admin/sehha", "page");
};

export type SehhaSaveResult = { ok: true } | { ok: false; error: SehhaField | "locked" | "server" };

/** A new request, or a change to one (the staff only while it's open and recent). */
export async function saveSehhaRequestAction(input: SehhaInput & { key?: string; id?: string; /** Who is changing it, when not the one who entered it. */ editor?: string }): Promise<SehhaSaveResult> {
  const role = await who(input.key);
  if (!role) return { ok: false, error: "server" };
  const today = riyadhDate();
  // Whether it's a record from the old spreadsheet is the store's to say, not the form's.
  const imported = Boolean(input.id && (await readSehha()).requests.find((r) => r.id === input.id)?.importKey);
  const checked = checkSehhaInput(input, today, imported);
  if (!checked.ok) return { ok: false, error: checked.field };
  const old = await seesOld(role);
  const at = new Date().toISOString();
  const editor = String(input.editor ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  const by = input.id && editor.length >= 2 ? editor : checked.value.enteredBy;
  try {
    const result = await changeSehha<SehhaSaveResult>((file) => {
      if (!input.id) {
        const request: SehhaRequest = { id: newSehhaId(), createdAt: at, status: "new", history: [{ at, by, status: "new" }], ...checked.value };
        return { next: { requests: [...file.requests, request] }, result: { ok: true } };
      }
      const found = file.requests.find((r) => r.id === input.id);
      if (!found) return { next: null, result: { ok: false, error: "server" } };
      if (found.status === "archived" && !old) return { next: null, result: { ok: false, error: "locked" } };
      // The branches' records are separate: only the control panel moves a request to the other one.
      if (role !== "admin" && branchOfTab(checked.value.tab) !== branchOfTab(found.tab)) return { next: null, result: { ok: false, error: "server" } };
      const recent = Date.now() - Date.parse(found.createdAt) < STAFF_DAYS * 86_400_000;
      if (role === "staff" && (!SEHHA_EDITABLE.includes(found.status) || !recent)) return { next: null, result: { ok: false, error: "locked" } };
      // A request sent back for a fix goes back to "new" once the staff correct it.
      const status: SehhaStatus = role === "staff" && found.status === "fix" ? "new" : found.status;
      const next: SehhaRequest = {
        ...found,
        ...checked.value,
        // Who first entered it stays; the edit is recorded in the history.
        enteredBy: found.enteredBy.trim().length >= 2 ? found.enteredBy : checked.value.enteredBy,
        status,
        updatedAt: at,
        history: [...found.history, { at, by, edit: true, ...(status !== found.status ? { status } : {}) }],
      };
      // Optional fields cleared in the form are removed.
      for (const k of ["fileNo", "profession", "employer", "leaveTo", "companion", "notes"] as const) if (!(k in checked.value)) delete next[k];
      // Everything is checked now: an imported record's unread cells are no longer needed.
      delete next.raw;
      delete next.approx;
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

/**
 * A request's status, with an optional note. The staff link changes the requests it shows (recent
 * ones), always with a name.
 */
export async function setSehhaStatusAction(input: { key?: string; id: string; status: string; note?: string; by?: string }): Promise<{ ok: boolean }> {
  const role = await who(input.key);
  if (!role) return { ok: false };
  const staff = role === "staff";
  const old = await seesOld(role);
  const status = SEHHA_STATUSES.find((s) => s === input.status);
  if (!status || (status === "archived" && !old)) return { ok: false };
  const note = String(input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || undefined;
  const name = String(input.by ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (staff && name.length < 2) return { ok: false };
  const by = name || (role === "admin" ? "لوحة التحكم" : "المشرف");
  const at = new Date().toISOString();
  const ok = await changeSehha((file) => {
    const found = file.requests.find((r) => r.id === input.id);
    if (!found || (found.status === "archived" && !old)) return { next: null, result: false };
    if (staff && Date.now() - Date.parse(found.createdAt) >= STAFF_DAYS * 86_400_000) return { next: null, result: false };
    if (found.status === status && !note) return { next: null, result: true };
    const next = { ...found, status, updatedAt: at, history: [...found.history, { at, by, status, ...(note ? { note } : {}) }] };
    return { next: { requests: file.requests.map((r) => (r.id === found.id ? next : r)) }, result: true };
  }).catch(() => false);
  if (ok) {
    if (!staff) await logActivity(role === "admin" ? await adminUser() : "supervisor", SECTION, "update", undefined);
    done();
  }
  return { ok };
}

/** Supervisor / control panel: the right ID number for a record whose number couldn't be read; nothing else changes. */
export async function setSehhaIdAction(input: { key?: string; id: string; nationalId: string; by?: string }): Promise<{ ok: true } | { ok: false; error: "nationalId" | "server" }> {
  const role = await who(input.key);
  if (role !== "supervisor" && role !== "admin") return { ok: false, error: "server" };
  const nationalId = cleanNationalId(String(input.nationalId ?? ""));
  if (!nationalId) return { ok: false, error: "nationalId" };
  const old = await seesOld(role);
  const by = String(input.by ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || (role === "admin" ? "لوحة التحكم" : "المشرف");
  const at = new Date().toISOString();
  const ok = await changeSehha((file) => {
    const found = file.requests.find((r) => r.id === input.id);
    if (!found || found.nationalId || (found.status === "archived" && !old)) return { next: null, result: false };
    const { nationalId: _, ...raw } = found.raw ?? {};
    const next: SehhaRequest = { ...found, nationalId, raw, updatedAt: at, history: [...found.history, { at, by, note: "تصحيح رقم الهوية" }] };
    if (!Object.keys(raw).length) delete next.raw;
    return { next: { requests: file.requests.map((r) => (r.id === found.id ? next : r)) }, result: true };
  }).catch(() => false);
  if (!ok) return { ok: false, error: "server" };
  await logActivity(role === "admin" ? await adminUser() : "supervisor", SECTION, "update", undefined);
  done();
  return { ok: true };
}

/** Supervisor / control panel: removes a request for good. */
export async function deleteSehhaRequestAction(input: { key?: string; id: string }): Promise<{ ok: boolean }> {
  const role = await who(input.key);
  if (role !== "supervisor" && role !== "admin") return { ok: false };
  const old = await seesOld(role);
  const ok = await changeSehha((file) => {
    if (!file.requests.some((r) => r.id === input.id && (r.status !== "archived" || old))) return { next: null, result: false };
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

function adminBack(form: FormData, query: string): never {
  const locale = String(form.get("locale") ?? "");
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/sehha?${query}`));
}

async function requireSehhaAdmin() {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !canUseSection(user, SECTION)) throw new Error("Unauthorized");
  return user;
}

/**
 * Control panel: imports the old spreadsheet (all its sheets) as «سجل سابق» records. Rows already
 * imported aren't added twice: they're read again and refreshed, unless someone changed them.
 */
export async function importSehhaAction(form: FormData) {
  const user = await requireSehhaAdmin();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 8 * 1024 * 1024) adminBack(form, "error=file");
  const at = new Date().toISOString();
  // One sheet as CSV: a correction of what is imported (the ID numbers Excel cut).
  if (/\.csv$/i.test((file as File).name)) {
    const rows = parseCsv(await (file as File).text());
    const corrected = await changeSehha((data) => {
      const result = correctFromCsv(data.requests, rows, (file as File).name, at, newSehhaId);
      return { next: result && (result.fixed || result.added) ? { requests: result.requests } : null, result: result && { tab: result.tab, fixed: result.fixed, added: result.added, left: result.left } };
    });
    if (!corrected) adminBack(form, "error=csv");
    await logActivity(user, SECTION, "import", `CSV: ${corrected!.fixed} + ${corrected!.added}`);
    done();
    adminBack(form, new URLSearchParams({ csv: corrected!.tab, fixed: String(corrected!.fixed), added: String(corrected!.added), left: String(corrected!.left) }).toString());
  }
  let parsed: ReturnType<typeof importSheets>;
  try {
    parsed = importSheets(readAllSheets(new Uint8Array(await (file as File).arrayBuffer())), at);
  } catch {
    adminBack(form, "error=file");
  }
  if (!parsed!.requests.length) adminBack(form, "error=empty");
  const { added, updated } = await changeSehha((data) => {
    const read = new Map<string, (typeof parsed.requests)[number]>();
    for (const r of parsed.requests) if (r.importKey && !read.has(r.importKey)) read.set(r.importKey, r);
    let updated = 0;
    const kept = data.requests.map((old) => {
      const now = old.importKey ? read.get(old.importKey) : undefined;
      if (!now) return old;
      read.delete(old.importKey!);
      if (old.status !== "archived" || old.history.length) return old;
      const next: SehhaRequest = { id: old.id, ...now };
      // An ID number corrected since (from the CSV) isn't damaged again by the Excel file.
      if (!next.nationalId && old.nationalId) {
        next.nationalId = old.nationalId;
        const { nationalId: _, ...raw } = next.raw ?? {};
        next.raw = raw;
        if (!Object.keys(raw).length) delete next.raw;
      }
      if (JSON.stringify(next) !== JSON.stringify(old)) updated += 1;
      return next;
    });
    const fresh = [...read.values()].map((r) => ({ id: newSehhaId(), ...r }));
    if (!fresh.length && !updated) return { next: null, result: { added: 0, updated: 0 } };
    return { next: { requests: [...kept, ...fresh] }, result: { added: fresh.length, updated } };
  });
  await logActivity(user, SECTION, "import", `${added} + ${updated}`);
  done();
  const partial = Object.values(parsed!.summary).reduce((n, s) => n + s.partial, 0);
  const guessed = Object.values(parsed!.summary).reduce((n, s) => n + s.guessed, 0);
  adminBack(form, new URLSearchParams({ imported: String(added), updated: String(updated), partial: String(partial), guessed: String(guessed) }).toString());
}

/** Control panel: removes every imported («سجل سابق») record that nobody has changed since. */
export async function deleteImportedSehhaAction(form: FormData) {
  const user = await requireSehhaAdmin();
  const removed = await changeSehha((data) => {
    const keep = data.requests.filter((r) => !(r.importKey && r.status === "archived" && !r.history.length));
    return keep.length === data.requests.length ? { next: null, result: 0 } : { next: { requests: keep }, result: data.requests.length - keep.length };
  });
  await logActivity(user, SECTION, "undo", String(removed));
  done();
  adminBack(form, `removed=${removed}`);
}

/** Control panel: shows or hides the old records in the supervisor's or the staff's link. */
export async function setSehhaOldAction(form: FormData) {
  const user = await requireSehhaAdmin();
  const show = form.get("show") === "1";
  await updateSettings(form.get("link") === "staff" ? { sehhaOldForStaff: show } : { sehhaOldForSupervisor: show });
  await logActivity(user, SECTION, "settings", undefined);
  done();
  adminBack(form, "");
}
