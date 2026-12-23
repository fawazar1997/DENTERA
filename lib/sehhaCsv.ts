// A sheet of the old spreadsheet uploaded as CSV, to correct what is already imported. In the
// Excel file many ID numbers were saved as 1.23456789E9, their last digits lost; the CSV has them
// whole. So the CSV doesn't add its rows again: it fills in those IDs, and adds only new rows.

import { foldArabic } from "./arabicSearch";
import { importSheets, type ImportedRow } from "./sehhaImport";
import { SEHHA_TABS, latinDigits, type SehhaRequest, type SehhaTab } from "./sehhaShared";

const TAB_NAMES: Record<SehhaTab, RegExp> = { f3: /ثالث/, f4: /رابع/, f5: /خامس/, khamis: /خميس/ };
const SHEET: Record<SehhaTab, string> = { f3: "الدور الثالث", f4: "الدور الرابع", f5: "الدور الخامس", khamis: "فرع الخميس" };

/** Whether a whole ID is the one a damaged number (1.23456789E9) was cut from. */
export function completes(damaged: string, id: string): boolean {
  const m = latinDigits(damaged).replace(/\s/g, "").match(/^(\d)(?:\.(\d+))?E\+?9$/i);
  if (!m || !/^\d{10}$/.test(id)) return false;
  // Cut or rounded: off by less than one of the last digit that was kept.
  return Math.abs(Number(id) - Number(`${m[1]}.${m[2] ?? "0"}`) * 1e9) < 10 ** (9 - (m[2]?.length ?? 0));
}

const person = (r: Pick<SehhaRequest, "patientName" | "birthDate" | "raw">) => `${foldArabic(r.patientName)}|${r.birthDate || foldArabic(r.raw?.birthDate ?? "")}`;

export type CsvResult = {
  tab: SehhaTab;
  requests: SehhaRequest[];
  /** ID numbers corrected. */
  fixed: number;
  added: number;
  /** ID numbers of this sheet that still can't be read. */
  left: number;
};

/** Corrects the imported records from a sheet's CSV rows. Null: not such a sheet, or its tab isn't known. */
export function correctFromCsv(existing: SehhaRequest[], rows: string[][], fileName: string, at: string, newId: () => string): CsvResult | null {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const cells = rows.map((r) => Object.fromEntries(r.slice(0, 26).flatMap((v, i) => (v ? [[letters[i], v]] : []))) as Record<string, string>);
  const read = (tab: SehhaTab) => importSheets([{ name: SHEET[tab], rows: cells }], at).requests;

  // The tab: the one whose imported patients these are, else the one the file is named after.
  const any = read("f3");
  if (!any.length) return null;
  const names = new Set(any.map((r) => foldArabic(r.patientName)));
  const shared = SEHHA_TABS.map((tab) => {
    const there = new Set(existing.filter((r) => r.tab === tab && r.importKey).map((r) => foldArabic(r.patientName)));
    return { tab, n: [...names].filter((x) => there.has(x)).length, some: there.size > 0 };
  }).sort((a, b) => b.n - a.n)[0];
  const named = SEHHA_TABS.find((tab) => TAB_NAMES[tab].test(fileName));
  const tab = shared.n >= names.size / 2 ? shared.tab : named && !existing.some((r) => r.tab === named && r.importKey) ? named : null;
  if (!tab) return null;

  const seen = new Set<string>();
  const sheet: ImportedRow[] = read(tab).filter((r) => !seen.has(r.importKey!) && seen.add(r.importKey!));
  const ids = new Map<string, Set<string>>();
  for (const r of sheet)
    if (r.nationalId)
      for (const key of [person(r), foldArabic(r.patientName)]) ids.set(key, (ids.get(key) ?? new Set()).add(r.nationalId));

  let fixed = 0;
  let left = 0;
  const count = new Map<string, number>();
  const requests = existing.map((r) => {
    if (r.tab !== tab) return r;
    if (r.importKey) count.set(foldArabic(r.patientName), (count.get(foldArabic(r.patientName)) ?? 0) + 1);
    const damaged = r.nationalId ? "" : r.raw?.nationalId ?? "";
    if (!damaged) return r;
    // The same patient's ID (name and birth date, else the name), and only if it completes the number.
    const found = [person(r), foldArabic(r.patientName)].map((key) => [...(ids.get(key) ?? [])].filter((id) => completes(damaged, id))).find((x) => x.length === 1);
    if (!found) {
      left += 1;
      return r;
    }
    fixed += 1;
    const { nationalId: _, ...raw } = r.raw!;
    const next: SehhaRequest = { ...r, nationalId: found[0], raw };
    if (!Object.keys(raw).length) delete next.raw;
    return next;
  });

  // A name the sheet has more often than was imported is new (by name alone: the two files can
  // write the other cells differently), unless it's a record someone has since renamed.
  const fresh = sheet.filter((r) => {
    const name = foldArabic(r.patientName);
    const n = count.get(name) ?? 0;
    if (n > 0) {
      count.set(name, n - 1);
      return false;
    }
    return !existing.some((x) => x.tab === tab && x.nationalId && x.nationalId === r.nationalId && x.leaveFrom === r.leaveFrom);
  });
  return { tab, requests: [...requests, ...fresh.map((r) => ({ id: newId(), ...r }))], fixed, added: fresh.length, left };
}
