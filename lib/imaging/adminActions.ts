"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionUser, type AdminUser } from "../auth";
import { canUseSection } from "../adminRoles";
import { defaultLocale, isLocale, localePath } from "../i18n";
import { logActivity } from "../activity";
import { checkDriveFolder, driveIdFromLink } from "../googleDrive";
import { hashCode, newAccessCode, newImagingId, newLinkKey, readImagingSettings, saveImagingSettings, type ImagingRole } from "./access";

// Control Panel → «ملف التصوير» (admin only).

const SECTION = "/imaging";

async function requireAdmin(): Promise<AdminUser> {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !canUseSection(user, SECTION)) throw new Error("Unauthorized");
  return user;
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function back(f: FormData, query: string): never {
  const locale = str(f, "locale");
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/imaging?${query}`));
}
const done = () => revalidatePath("/[locale]/admin/imaging", "page");

export async function saveImagingFolderAction(f: FormData) {
  const user = await requireAdmin();
  const id = driveIdFromLink(str(f, "folder"));
  if (!id) back(f, "error=folder");
  const name = await checkDriveFolder(id);
  if (name === null) back(f, "error=folder");
  const s = await readImagingSettings(true);
  if (s.rootFolderId !== id) {
    s.rootFolderId = id;
    s.rootFolderName = name;
    s.patientsFolderId = undefined;
  }
  s.key ??= newLinkKey();
  await saveImagingSettings(s);
  await logActivity(user, SECTION, "link", name);
  done();
  back(f, "saved=folder");
}

export async function renewImagingLinkAction(f: FormData) {
  const user = await requireAdmin();
  const s = await readImagingSettings(true);
  s.key = newLinkKey();
  await saveImagingSettings(s);
  await logActivity(user, SECTION, "settings", "link");
  done();
  back(f, "saved=link");
}

export async function saveImagingOptionsAction(f: FormData) {
  const user = await requireAdmin();
  const s = await readImagingSettings(true);
  s.keepOriginalScans = f.get("keepOriginalScans") === "on";
  await saveImagingSettings(s);
  await logActivity(user, SECTION, "settings", "options");
  done();
  back(f, "saved=options");
}

export type CodeResult = { name?: string; code?: string; error?: string };

const roleOf = (f: FormData): ImagingRole => {
  const r = str(f, "role");
  return r === "assistant" || r === "manager" ? r : "doctor";
};
/** An assistant's doctors: only people who are doctors. */
const doctorIdsOf = (f: FormData, s: { users: { id: string; role: ImagingRole }[] }) => {
  const ids = new Set(f.getAll("doctorIds").map(String));
  return s.users.filter((u) => u.role === "doctor" && ids.has(u.id)).map((u) => u.id);
};

/** Adds a person, or gives an existing one a new code. The code is returned once and never kept. */
export async function issueImagingCodeAction(_prev: CodeResult, f: FormData): Promise<CodeResult> {
  const user = await requireAdmin();
  const s = await readImagingSettings(true);
  const id = str(f, "id");
  const code = newAccessCode();
  let person = s.users.find((u) => u.id === id);
  if (!person) {
    const name = str(f, "name").slice(0, 60);
    if (!name) return { error: "name" };
    const role = roleOf(f);
    person = { id: newImagingId(), name, role, active: true, createdAt: new Date().toISOString() };
    const nameEn = str(f, "nameEn").slice(0, 60);
    if (nameEn) person.nameEn = nameEn;
    if (role === "assistant") person.doctorIds = doctorIdsOf(f, s);
    s.users.push(person);
  }
  Object.assign(person, hashCode(code), { active: true });
  s.key ??= newLinkKey();
  await saveImagingSettings(s);
  await logActivity(user, SECTION, id ? "update" : "create", person.name);
  done();
  return { name: person.name, code };
}

export async function updateImagingUserAction(f: FormData) {
  const user = await requireAdmin();
  const s = await readImagingSettings(true);
  const person = s.users.find((u) => u.id === str(f, "id"));
  if (person) {
    if (f.get("delete") === "1") s.users = s.users.filter((u) => u !== person);
    else {
      person.name = str(f, "name").slice(0, 60) || person.name;
      const nameEn = str(f, "nameEn").slice(0, 60);
      if (nameEn) person.nameEn = nameEn;
      else delete person.nameEn;
      person.role = roleOf(f);
      person.active = f.get("active") === "on";
      if (person.role === "assistant") person.doctorIds = doctorIdsOf(f, s);
      else delete person.doctorIds;
    }
    await saveImagingSettings(s);
    await logActivity(user, SECTION, f.get("delete") === "1" ? "delete" : "update", person.name);
  }
  done();
  back(f, "saved=user");
}
