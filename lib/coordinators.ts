// Booking coordinators (منسقات الحجوزات) and which doctors each one follows, by period and branch,
// with the doctor's monthly revenue target. Kept in the private store (ops/coordinators.json), so a
// change also refreshes the cached dashboards.

import { randomBytes, timingSafeEqual } from "node:crypto";
import { readPrivateFile, putPrivateFile } from "./privateBlob";
import { readFirstSheet } from "./spreadsheet";
import { partnerDoctor } from "./financeNames";
import type { Doctor } from "./types";

export type CoordBranch = "abha" | "khamis" | "both";

/** `key`: her private link (/coordinators/<key>) to her own results only. */
export type Coordinator = { id: string; name: string; active: boolean; key?: string };

export type Assignment = {
  id: string;
  coordinatorId: string;
  /** A control panel doctor. */
  doctorId: string;
  branch: CoordBranch;
  /** Monthly revenue target (SAR). */
  target: number;
  /** YYYY-MM-DD, inclusive. */
  from: string;
  /** YYYY-MM-DD, inclusive; missing: ongoing. */
  to?: string;
};

export type CoordinatorsFile = { coordinators: Coordinator[]; assignments: Assignment[]; updatedAt?: string; /** The distribution set up from the server's settings (its fingerprint), once. */ seeded?: string };

const PATH = "ops/coordinators.json";

export async function readCoordinators(): Promise<CoordinatorsFile> {
  try {
    const bytes = await readPrivateFile(PATH);
    const saved = bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Partial<CoordinatorsFile>) : null;
    return { coordinators: saved?.coordinators ?? [], assignments: saved?.assignments ?? [], updatedAt: saved?.updatedAt, seeded: saved?.seeded };
  } catch {
    return { coordinators: [], assignments: [] };
  }
}

export async function saveCoordinators(file: CoordinatorsFile): Promise<void> {
  await putPrivateFile(PATH, new TextEncoder().encode(JSON.stringify({ ...file, updatedAt: new Date().toISOString() })), "application/json");
}

export const newCoordId = () => randomBytes(6).toString("base64url");
export const newCoordinatorKey = () => randomBytes(24).toString("base64url");

/** Gives a private link to every coordinator without one; true when something changed. */
export function giveKeys(data: CoordinatorsFile): boolean {
  let changed = false;
  for (const c of data.coordinators)
    if (!c.key) {
      c.key = newCoordinatorKey();
      changed = true;
    }
  return changed;
}

function sameKey(saved: string | undefined, key: string): boolean {
  if (!saved || !key) return false;
  const a = Buffer.from(saved);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The active coordinator whose private link this is (null: none). */
export async function coordinatorByKey(key: string | undefined | null): Promise<Coordinator | null> {
  if (!key || key.length < 20) return null;
  const { coordinators } = await readCoordinators();
  return coordinators.find((c) => c.active && sameKey(c.key, key)) ?? null;
}
export const isDay = (v: string | undefined): v is string => /^\d{4}-\d{2}-\d{2}$/.test(v ?? "") && !Number.isNaN(Date.parse(v!));

/** The last day of a YYYY-MM month. */
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** The day before a YYYY-MM-DD date. */
export function dayBefore(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10);
}

/** The part of an assignment inside a month (null: none). */
export function spanInMonth(a: Pick<Assignment, "from" | "to">, month: string): { from: string; to: string } | null {
  const start = `${month}-01`;
  const end = monthEnd(month);
  const from = a.from > start ? a.from : start;
  const to = a.to && a.to < end ? a.to : end;
  return from <= to ? { from, to } : null;
}

const branchesOf = (b: CoordBranch) => (b === "both" ? ["abha", "khamis"] : [b]);

/** Assignments where the same doctor and branch have two coordinators on the same day. */
export function overlaps(assignments: Assignment[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < assignments.length; i++)
    for (let j = i + 1; j < assignments.length; j++) {
      const a = assignments[i];
      const b = assignments[j];
      if (a.doctorId !== b.doctorId || a.coordinatorId === b.coordinatorId) continue;
      if (!branchesOf(a.branch).some((x) => branchesOf(b.branch).includes(x))) continue;
      const aTo = a.to ?? "9999-12-31";
      const bTo = b.to ?? "9999-12-31";
      if (a.from <= bTo && b.from <= aTo) {
        out.add(a.id);
        out.add(b.id);
      }
    }
  return out;
}

export const branchOfText = (v: string): CoordBranch | null =>
  /فرعين|الفرعين|both|كلا/i.test(v) ? "both" : /خميس|khamis/i.test(v) ? "khamis" : /ابها|أبها|abha/i.test(v) ? "abha" : null;
const amountOf = (v: string | undefined) => {
  const n = Number(String(v ?? "").replace(/[,\s٬]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  return Number.isFinite(n) ? n : 0;
};

export type ImportRow = { line: number; coordinator: string; doctor: string; branch: CoordBranch | null; target: number; doctorId?: string };

/**
 * The distribution spreadsheet («التوزيع الجديد للمنسقات»): المنسقة | الطبيب | الفرع | التارجت المستهدف,
 * one row per doctor. Columns are found by their titles; each doctor is matched to a control
 * panel doctor by the Arabic name (unmatched rows come back without doctorId).
 */
export function parseDistribution(file: Uint8Array, doctors: Doctor[]): ImportRow[] {
  const rows = readFirstSheet(file);
  const at = rows.findIndex((r) => Object.values(r).some((v) => /المنسق/.test(v)) && Object.values(r).some((v) => /الطبيب/.test(v)));
  if (at < 0) throw new Error("format");
  const col: Record<string, string> = {};
  for (const [letter, title] of Object.entries(rows[at])) {
    if (/المنسق/.test(title)) col.coordinator ??= letter;
    else if (/الطبيب/.test(title)) col.doctor ??= letter;
    else if (/الفرع/.test(title)) col.branch ??= letter;
    else if (/تارجت|الهدف|target/i.test(title)) col.target ??= letter;
  }
  const out: ImportRow[] = [];
  let coordinator = "";
  rows.slice(at + 1).forEach((r, i) => {
    // A coordinator's name may be written once for her group (merged cells).
    coordinator = (r[col.coordinator] ?? "").trim() || coordinator;
    const doctor = (r[col.doctor] ?? "").trim();
    if (!doctor || !coordinator) return;
    const official = partnerDoctor(doctor, doctors);
    out.push({ line: at + i + 2, coordinator, doctor, branch: branchOfText(r[col.branch] ?? ""), target: amountOf(r[col.target]), doctorId: official?.id });
  });
  if (!out.length) throw new Error("format");
  return out;
}

/**
 * Puts a distribution in force from a date: each matched doctor's earlier open assignments end the
 * day before (any starting on or after it are replaced); coordinators are created when new.
 */
export function applyDistribution(data: CoordinatorsFile, rows: ImportRow[], from: string): { added: number; unmatched: string[] } {
  let added = 0;
  const unmatched: string[] = [];
  for (const r of rows) {
    if (!r.doctorId || !r.branch) {
      unmatched.push(r.doctor);
      continue;
    }
    let coord = data.coordinators.find((c) => c.name.replace(/\s+/g, "") === r.coordinator.replace(/\s+/g, ""));
    if (!coord) data.coordinators.push((coord = { id: newCoordId(), name: r.coordinator, active: true, key: newCoordinatorKey() }));
    data.assignments = data.assignments
      .filter((a) => a.doctorId !== r.doctorId || a.from < from)
      .map((a) => (a.doctorId === r.doctorId && (!a.to || a.to >= from) ? { ...a, to: dayBefore(from) } : a));
    data.assignments.push({ id: newCoordId(), coordinatorId: coord.id, doctorId: r.doctorId, branch: r.branch, target: r.target, from });
    added++;
  }
  return { added, unmatched };
}
