// Who may open Dentera Imaging: a secret link (dentera.com.sa/imaging/<key>) plus each person's own
// access code, both set in Control Panel → «ملف التصوير». Codes are kept only as scrypt hashes; a
// session cookie is signed with the server secret and the person's code hash, so resetting a code
// (or renewing the link) signs that person (or everyone) out.

import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { readPrivateFile, putPrivateFile } from "../privateBlob";
import { doctorKey } from "./types";

export { doctorKey };

/** doctor: own patients; assistant: the patients of the doctors they are linked to; manager: everyone. */
export type ImagingRole = "doctor" | "assistant" | "manager";
export type ImagingUser = {
  id: string;
  name: string;
  role: ImagingRole;
  /** The name in English (English pages and reports); the Arabic name otherwise. */
  nameEn?: string;
  active: boolean;
  /** An assistant's doctors (user ids). */
  doctorIds?: string[];
  /** scrypt(code, salt), hex. */
  codeHash?: string;
  salt?: string;
  createdAt: string;
  lastLoginAt?: string;
};
export type ImagingSettings = {
  /** The secret part of the link. */
  key?: string;
  /** The Drive folder everything is kept in. */
  rootFolderId?: string;
  rootFolderName?: string;
  /** Sub-folders made in it («المرضى»). */
  patientsFolderId?: string;
  users: ImagingUser[];
  /** Keep original scans next to the compressed ones («حفظ الأصل»). */
  keepOriginalScans?: boolean;
  /** Case types the patients are filtered by (edited in the app). */
  caseTypes?: string[];
  updatedAt?: string;
};

const PATH = "imaging/settings.json";
export const IMAGING_COOKIE = "dentera_imaging";
const SESSION_HOURS = 12;

let cached: { at: number; data: ImagingSettings } | null = null;

export async function readImagingSettings(fresh = false): Promise<ImagingSettings> {
  if (!fresh && cached && Date.now() - cached.at < 15_000) return cached.data;
  let data: ImagingSettings = { users: [] };
  try {
    const bytes = await readPrivateFile(PATH);
    if (bytes) {
      const saved = JSON.parse(new TextDecoder().decode(bytes)) as Partial<ImagingSettings>;
      data = { ...saved, users: saved.users ?? [] };
    }
  } catch {
    // An unreadable file reads as not set up.
  }
  cached = { at: Date.now(), data };
  return data;
}

export async function saveImagingSettings(data: ImagingSettings): Promise<void> {
  const next = { ...data, updatedAt: new Date().toISOString() };
  await putPrivateFile(PATH, new TextEncoder().encode(JSON.stringify(next)), "application/json");
  cached = { at: Date.now(), data: next };
}

export const newImagingId = () => randomBytes(8).toString("base64url");
export const newLinkKey = () => randomBytes(18).toString("base64url");

/** A new access code: 8 characters without look-alikes, shown once as XXXX-XXXX. */
export function newAccessCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += alphabet[randomInt(alphabet.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
const normalCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function hashCode(code: string, salt = randomBytes(16).toString("hex")): { codeHash: string; salt: string } {
  return { codeHash: scryptSync(normalCode(code), salt, 32).toString("hex"), salt };
}

/** The key in the address is the link's (constant-time compare). */
export function keyMatches(settings: ImagingSettings, key: string | undefined): boolean {
  if (!settings.key || !key) return false;
  const a = createHash("sha256").update(settings.key).digest();
  const b = createHash("sha256").update(key).digest();
  return timingSafeEqual(a, b);
}

/** The user whose code this is (null: none / inactive). */
export function userForCode(settings: ImagingSettings, code: string): ImagingUser | null {
  const plain = normalCode(code);
  if (plain.length < 6) return null;
  for (const u of settings.users) {
    if (!u.active || !u.codeHash || !u.salt) continue;
    const got = scryptSync(plain, u.salt, 32);
    if (timingSafeEqual(got, Buffer.from(u.codeHash, "hex"))) return u;
  }
  return null;
}

function secret(): string {
  const s = process.env.SESSION_SECRET || (process.env.VERCEL ? "" : "dev-only-insecure-secret-change-me");
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}
const sign = (payload: string, user: ImagingUser, key: string) =>
  createHmac("sha256", `${secret()}\nimaging\n${key}\n${user.codeHash ?? ""}`).update(payload).digest("base64url");

export function sessionToken(settings: ImagingSettings, user: ImagingUser): string {
  const payload = `${user.id}~${Date.now() + SESSION_HOURS * 3600_000}`;
  return `${payload}.${sign(payload, user, settings.key ?? "")}`;
}
export const SESSION_MAX_AGE = SESSION_HOURS * 3600;

/** The signed-in person (null: no, forged, expired or reset session). */
export function sessionUserOf(settings: ImagingSettings, token: string | undefined): ImagingUser | null {
  if (!token || !settings.key) return null;
  const [payload, signature] = token.split(".");
  const [id, expires] = (payload ?? "").split("~");
  const user = settings.users.find((u) => u.id === id && u.active);
  if (!user || !signature || !(Number(expires) > Date.now())) return null;
  const want = Buffer.from(sign(payload, user, settings.key));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got) ? user : null;
}

// Wrong codes from one address are slowed down: after 5 within 15 minutes, a wait.
const attempts = new Map<string, { n: number; first: number }>();
export function loginBlocked(ip: string): boolean {
  const a = attempts.get(ip);
  if (!a) return false;
  if (Date.now() - a.first > 15 * 60_000) {
    attempts.delete(ip);
    return false;
  }
  return a.n >= 5;
}
export function loginFailed(ip: string) {
  const a = attempts.get(ip);
  if (!a || Date.now() - a.first > 15 * 60_000) attempts.set(ip, { n: 1, first: Date.now() });
  else a.n++;
}
export const loginSucceeded = (ip: string) => attempts.delete(ip);

// --- Who sees which patients ---

export type DoctorRef = { id: string; name: string; nameEn?: string };
/** The patients a person may see: all of them, or those of these doctors (by id; by name for patients saved before ids). */
export type PatientScope = { all: true } | { all: false; ids: Set<string>; names: Set<string> };

/** The doctors a person may file patients under (the «الطبيب» list). */
export function doctorsFor(settings: ImagingSettings, user: ImagingUser): DoctorRef[] {
  const active = settings.users.filter((u) => u.role === "doctor" && u.active);
  const list = user.role === "manager" ? active : user.role === "doctor" ? [user] : active.filter((d) => user.doctorIds?.includes(d.id));
  return list.map((d) => ({ id: d.id, name: d.name, nameEn: d.nameEn || undefined })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

export function scopeFor(settings: ImagingSettings, user: ImagingUser): PatientScope {
  if (user.role === "manager") return { all: true };
  const docs = doctorsFor(settings, user);
  return { all: false, ids: new Set(docs.map((d) => d.id)), names: new Set(docs.flatMap((d) => [d.name, d.nameEn ?? ""].filter(Boolean).map(doctorKey))) };
}

export function inScope(scope: PatientScope, p: { doctorId?: string; doctor: string }): boolean {
  if (scope.all) return true;
  return p.doctorId ? scope.ids.has(p.doctorId) : scope.names.has(doctorKey(p.doctor));
}
