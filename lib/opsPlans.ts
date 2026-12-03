// Treatment plans (Dental Treatments Report) and new patients (Patients Report), as the robot sends
// them: no names, IDs or mobiles; the patient only as the robot's one-way code. One file per month
// (by the plan's creation date / the patient's date added): ops/plans/<YYYY-MM>.json,
// ops/newpatients/<YYYY-MM>.json.

import { readPrivateFile, putPrivateFile } from "./privateBlob";

/** One service line of a treatment plan. */
export type PlanLine = {
  /** Treatment ID: lines of one plan share it. */
  id: string;
  /** YYYY-MM-DD the plan was created. */
  created: string;
  createdBy: string;
  /** The doctor of the line; blank while the line isn't carried out. */
  doctor: string;
  clinic: string;
  /** The plan's amount and paid amount (the same on every line of a plan: counted once). */
  amount: number;
  paid: number;
  pcode: string;
};

export type NewPatient = { added: string; firstDoctor: string; pcode: string };

const key = (s: unknown) => String(s ?? "").toLowerCase().replace(/[\s_.\-/()]+/g, "");
const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** dd/mm/yyyy, yyyy-mm-dd or yyyy/mm/dd (with or without a time) → YYYY-MM-DD. */
export function isoDate(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** The robot's CSV of the Dental Treatments Report (columns found by their titles). */
export function parsePlans(table: string[][]): PlanLine[] {
  const at = table.findIndex((r) => r.some((c) => key(c) === "treatmentid"));
  if (at < 0) return [];
  const head = table[at].map(key);
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const c = {
    id: col("treatmentid"),
    created: col("createddate", "creationdate", "created"),
    createdBy: col("createdby"),
    doctor: col("doctorname", "doctor"),
    clinic: col("clinic", "clinicname"),
    amount: col("planamount"),
    paid: col("paidamount"),
    pcode: col("fileno", "patientfileno"),
  };
  const out: PlanLine[] = [];
  for (const r of table.slice(at + 1)) {
    const id = String(r[c.id] ?? "").trim();
    const created = isoDate(r[c.created]);
    if (!id || !created) continue;
    out.push({
      id: id.slice(0, 30),
      created,
      createdBy: String(r[c.createdBy] ?? "").trim().slice(0, 80),
      doctor: String(r[c.doctor] ?? "").trim().slice(0, 80),
      clinic: String(r[c.clinic] ?? "").trim().slice(0, 60),
      amount: num(r[c.amount]),
      paid: num(r[c.paid]),
      pcode: /^[0-9a-f]{16}$/.test(String(r[c.pcode] ?? "")) ? String(r[c.pcode]) : "",
    });
  }
  return out;
}

/** The robot's CSV of the Patients Report. */
export function parseNewPatients(table: string[][]): NewPatient[] {
  const at = table.findIndex((r) => r.some((c) => key(c) === "firstdoctor"));
  if (at < 0) return [];
  const head = table[at].map(key);
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const c = { added: col("dateadded", "addeddate", "addedon", "registrationdate"), doctor: col("firstdoctor"), pcode: col("fileno", "patientfileno") };
  const out: NewPatient[] = [];
  for (const r of table.slice(at + 1)) {
    const added = isoDate(r[c.added]);
    if (!added) continue;
    out.push({
      added,
      firstDoctor: String(r[c.doctor] ?? "").trim().slice(0, 80),
      pcode: /^[0-9a-f]{16}$/.test(String(r[c.pcode] ?? "")) ? String(r[c.pcode]) : "",
    });
  }
  return out;
}

async function readRows<T>(path: string): Promise<T[] | null> {
  try {
    const bytes = await readPrivateFile(path);
    return bytes ? ((JSON.parse(new TextDecoder().decode(bytes)) as { rows: T[] }).rows ?? []) : null;
  } catch {
    return null;
  }
}

/** Null: that month was never imported (as opposed to an empty month). */
export const readPlansMonth = (month: string) => readRows<PlanLine>(`ops/plans/${month}.json`);
export const readNewPatientsMonth = (month: string) => readRows<NewPatient>(`ops/newpatients/${month}.json`);

/** Replaces a month's rows (each run sends the whole month so far); returns how many are stored. */
export async function saveMonthRows(kind: "plans" | "newpatients", month: string, rows: unknown[]): Promise<number> {
  await putPrivateFile(`ops/${kind}/${month}.json`, new TextEncoder().encode(JSON.stringify({ rows })), "application/json");
  return ((await readRows<unknown>(`ops/${kind}/${month}.json`)) ?? []).length;
}
