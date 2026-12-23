import fs from "node:fs";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { BlobPreconditionFailedError } from "@vercel/blob";
import { isBlobConfigured } from "./blob";
import { privateStore, readBlobJson, writeBlobJson } from "./privateBlob";
import { getSettings } from "./db";

// Patients' requests for the Sehha platform (sick leaves and visit notes), entered by the
// clinics' staff in place of the shared spreadsheet («بيانات المراجعين لمنصة صحة»): one tab
// per floor / branch, the same columns, and a status. Patient data, so it's kept only in the
// private store (never the public one), and only private links and the control panel see it.

export * from "./sehhaShared";
import type { SehhaFile } from "./sehhaShared";

const SEHHA_PATH = "data/sehha.json";
const LOCAL_PATH = path.join(process.cwd(), "data", "sehha.local.json");

const empty = (): SehhaFile => ({ requests: [] });

function readLocal(): SehhaFile {
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(LOCAL_PATH, "utf-8")) };
  } catch {
    return empty();
  }
}

/** Online, only the private store: patient data never goes to the public one. */
function requirePrivate() {
  if (!privateStore()) throw new Error("The private store isn't connected");
}

export async function readSehha(): Promise<SehhaFile> {
  if (!isBlobConfigured()) return readLocal();
  if (!privateStore()) return empty();
  return { ...empty(), ...(await readBlobJson<SehhaFile>(SEHHA_PATH))?.data };
}

/** Applies a change, redone on the newer version if someone saved in between. */
export async function changeSehha<T>(change: (file: SehhaFile) => { next: SehhaFile | null; result: T }): Promise<T> {
  if (!isBlobConfigured()) {
    const { next, result } = change(readLocal());
    if (next) fs.writeFileSync(LOCAL_PATH, JSON.stringify(next));
    return result;
  }
  requirePrivate();
  for (let attempt = 0; attempt < 8; attempt++) {
    const saved = await readBlobJson<SehhaFile>(SEHHA_PATH, { forWrite: true });
    const { next, result } = change({ ...empty(), ...saved?.data });
    if (!next) return result;
    try {
      await writeBlobJson(SEHHA_PATH, next, saved ? { ifMatch: saved.etag } : { create: true });
      return result;
    } catch (error) {
      const conflict = error instanceof BlobPreconditionFailedError || (!saved && /exist/i.test(String(error)));
      if (!conflict) throw error;
      await new Promise((r) => setTimeout(r, 50 + Math.random() * 200));
    }
  }
  throw new Error("Sehha store is busy, try again");
}

export const newSehhaId = () => randomBytes(9).toString("base64url");

function sameKey(saved: string | undefined, key: string): boolean {
  if (!saved || !key) return false;
  const a = Buffer.from(saved);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Whose private link this is: the supervisor (everything), the staff (enter and follow), or nobody. */
export async function sehhaRole(key: string | undefined | null): Promise<"supervisor" | "staff" | null> {
  if (!key) return null;
  const settings = await getSettings();
  if (sameKey(settings.bookingsSupervisorKey, key)) return "supervisor";
  if (sameKey(settings.sehhaKey, key)) return "staff";
  return null;
}

