// Doctors' commissions: the store, the calculation, and the spreadsheets.
//
// Private files (Blob online, data/private-files locally):
//   finance/commissions/rules.json        every doctor's rules, the settings
//   finance/commissions/<YYYY-MM>.json    a month: report figures, manual items, approval, payments
//   finance/commissions/months.json       the months that have a file
//
// Under finance/, so a save clears the cached finance views.

import { randomBytes } from "node:crypto";
import { readPrivateFile, putPrivateFile } from "./privateBlob";
import { readAnyTable, readFirstSheet } from "./spreadsheet";
import { headerWorkbook } from "./xlsxWrite";
import {
  DEFAULT_COMM_SETTINGS,
  type CommBranch,
  type CommDoctor,
  type CommLine,
  type CommManual,
  type CommMonth,
  type CommRules,
  type NamedAmount,
} from "./commissionTypes";

export * from "./commissionTypes";

const DIR = "finance/commissions";

async function readJson<T>(path: string): Promise<T | null> {
  const bytes = await readPrivateFile(path).catch(() => null);
  if (!bytes) return null;
  try {
    return JSON.parse(Buffer.from(bytes).toString("utf-8")) as T;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await putPrivateFile(path, new TextEncoder().encode(JSON.stringify(value)), "application/json");
}

export async function readRules(): Promise<CommRules> {
  const saved = await readJson<Partial<CommRules>>(`${DIR}/rules.json`);
  return {
    doctors: saved?.doctors ?? [],
    settings: { ...DEFAULT_COMM_SETTINGS, ...(saved?.settings ?? {}) },
    updatedAt: saved?.updatedAt,
  };
}

export async function saveRules(rules: CommRules): Promise<void> {
  await writeJson(`${DIR}/rules.json`, { ...rules, updatedAt: new Date().toISOString() });
}

export const isMonth = (m: string | undefined): m is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? "");

export async function readMonths(): Promise<string[]> {
  return ((await readJson<string[]>(`${DIR}/months.json`)) ?? []).filter(isMonth).sort();
}

export async function readMonth(month: string): Promise<CommMonth> {
  const saved = await readJson<Partial<CommMonth>>(`${DIR}/${month}.json`);
  return { month, manual: {}, payments: {}, ...(saved ?? {}) };
}

export async function saveMonth(data: CommMonth): Promise<void> {
  await writeJson(`${DIR}/${data.month}.json`, data);
  const months = await readMonths();
  if (!months.includes(data.month)) await writeJson(`${DIR}/months.json`, [...months, data.month].sort());
}

export function newDoctorId(): string {
  return randomBytes(6).toString("base64url");
}

export function newDoctorKey(): string {
  return randomBytes(24).toString("base64url");
}

// --- The calculation ---

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = (list: { amount: number }[]) => r2(list.reduce((s, x) => s + (Number.isFinite(x.amount) ? x.amount : 0), 0));

/** A name as compared between the rules and the reports (case, spaces, Arabic letter forms). */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/^\s*(dr|د)\s*[.:]?\s*/i, "")
    .replace(/[\s.\-_,]+/g, " ")
    .trim();
}

/** The figures of the report names that belong to a doctor. */
function byNames<T>(table: Record<string, T> | undefined, names: string[]): T[] {
  if (!table) return [];
  const want = new Set(names.map(nameKey));
  return Object.entries(table)
    .filter(([name]) => want.has(nameKey(name)))
    .map(([, v]) => v);
}

/** The manual items of a doctor for a month (the usual fixed items when none were set). */
export function manualOf(month: CommMonth, doctor: CommDoctor): CommManual {
  const m = month.manual[doctor.id];
  return { labs: m?.labs ?? [], implants: m?.implants ?? {}, preItems: m?.preItems ?? [], fixed: m?.fixed ?? doctor.fixed, note: m?.note, updatedAt: m?.updatedAt };
}

/** One doctor's month, every line (the rules of the «البرومت»). */
export function calculate(doctor: CommDoctor, month: CommMonth, rules: CommRules): CommLine {
  const names = doctor.pmsNames.length ? doctor.pmsNames : [doctor.name];
  const income = byNames(month.income?.byName, names);
  const revenue = r2(income.reduce((s, x) => s + x.patientNet, 0));
  const tax = r2(income.reduce((s, x) => s + x.tax, 0));
  const netRevenue = r2(revenue - tax);
  const manual = manualOf(month, doctor);
  const implants = doctor.implantsBeforeRate
    ? rules.settings.implants.map((t) => ({ name: t.name, count: Math.max(0, Math.round(manual.implants[t.name] ?? 0)), price: t.amount })).filter((x) => x.count > 0)
    : [];
  const implantsCost = r2(implants.reduce((s, x) => s + x.count * x.price, 0));
  const preItems = manual.preItems.filter((x) => x.amount);
  const preTotal = sum(preItems);
  const fee = doctor.fee || 0;
  const base = r2(netRevenue - fee - implantsCost - preTotal);
  let rateAmount = r2(doctor.rate * base);
  if (doctor.noNegative && rateAmount < 0) rateAmount = 0;
  const materials = r2(byNames(month.materials?.byName, names).reduce((s, x) => s + x, 0));
  const labs = manual.labs.filter((x) => x.amount);
  const labsTotal = sum(labs);
  const shareRate = rules.settings.materialsShare;
  const share = r2(shareRate * (materials + labsTotal));
  const fixed = (manual.fixed ?? []).filter((x) => x.amount);
  const fixedTotal = sum(fixed);
  return {
    doctorId: doctor.id,
    name: doctor.name,
    branch: doctor.branch,
    revenue,
    tax,
    netRevenue,
    fee,
    implants,
    implantsCost,
    preItems,
    preTotal,
    base,
    rate: doctor.rate,
    noNegative: doctor.noNegative,
    rateAmount,
    materials,
    labs,
    labsTotal,
    shareRate,
    share,
    fixed,
    fixedTotal,
    net: r2(rateAmount - share - fixedTotal),
    noIncome: !month.income,
  };
}

/** A month's lines: the approved ones as approved, otherwise calculated now. */
export function monthLines(month: CommMonth, rules: CommRules): CommLine[] {
  if (month.approved) return Object.values(month.approved.lines);
  return rules.doctors.filter((d) => d.active).map((d) => calculate(d, month, rules));
}

/** Report names in the month that belong to no doctor (doctors still to add, or a spelling to link). */
export function unlinkedNames(month: CommMonth, rules: CommRules): string[] {
  const linked = new Set(rules.doctors.flatMap((d) => (d.pmsNames.length ? d.pmsNames : [d.name]).map(nameKey)));
  const names = [...Object.keys(month.income?.byName ?? {}), ...Object.keys(month.materials?.byName ?? {})];
  return [...new Set(names)].filter((n) => !linked.has(nameKey(n))).sort();
}

// --- The rules spreadsheet ---

const yes = (v: string | undefined) => /^(نعم|yes|y|true|1|✓)$/i.test((v ?? "").trim());
const list = (v: string | undefined) =>
  (v ?? "")
    .split(/[،;\n]+|,(?!\d)/)
    .map((x) => x.trim())
    .filter(Boolean);
const amountOf = (v: string | undefined) => {
  const n = Number((v ?? "").replace(/[,\s٬]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  return Number.isFinite(n) ? n : NaN;
};
/** «رسوم الايتيرو 269», «محمد خالد 2,100» → name and amount. */
export function fixedItems(v: string | undefined): NamedAmount[] {
  return list(v)
    .map((item) => {
      const m = item.match(/^(.*?)[\s:=-]*([\d٠-٩][\d٠-٩,٬.]*)\s*(ريال|ر\.س|sar)?$/i);
      return m ? { name: m[1].trim() || item, amount: amountOf(m[2]) } : { name: item, amount: 0 };
    })
    .filter((x) => x.name);
}
const branchOf = (v: string | undefined): CommBranch => (/خميس|khamis/i.test(v ?? "") ? "khamis" : "abha");
const rateOf = (v: string | undefined) => {
  const n = amountOf((v ?? "").replace("%", ""));
  return !Number.isFinite(n) ? NaN : n > 1 ? n / 100 : n;
};

/** Columns of the rules sheet, found by their titles (A–I as in the clinic's file). */
const RULE_COLUMNS: [keyof CommRuleRow, RegExp][] = [
  ["name", /^الطبيب$|^doctor$/i],
  ["branch", /الفرع|branch/i],
  ["rate", /^النسبة$|^rate$/i],
  ["fee", /رسوم التشغيل|operating/i],
  ["implants", /زرعات|implant/i],
  ["preItems", /قبل النسبة|before the rate/i],
  ["labs", /المعامل|labs/i],
  ["fixed", /بالكامل|in full|fixed/i],
  ["noNegative", /بالسالب|negative/i],
];
type CommRuleRow = { name: string; branch: string; rate: string; fee: string; implants: string; preItems: string; labs: string; fixed: string; noNegative: string };

/**
 * The doctors in the rules spreadsheet (sheet «الأطباء»): one row per doctor.
 * Throws "format" when the title row isn't found.
 */
export function parseRulesWorkbook(file: Uint8Array): Omit<CommDoctor, "id" | "pmsNames" | "key" | "active">[] {
  const rows = readFirstSheet(file);
  const headerAt = rows.findIndex((r) => Object.values(r).some((v) => /^الطبيب$|^doctor$/i.test(v.trim())) && Object.values(r).some((v) => /^النسبة$|^rate$/i.test(v.trim())));
  if (headerAt < 0) throw new Error("format");
  const col: Partial<Record<keyof CommRuleRow, string>> = {};
  for (const [letter, title] of Object.entries(rows[headerAt])) {
    const hit = RULE_COLUMNS.find(([key, re]) => !col[key] && re.test(title.trim()));
    if (hit) col[hit[0]] = letter;
  }
  if (!col.name || !col.rate) throw new Error("format");
  const out: Omit<CommDoctor, "id" | "pmsNames" | "key" | "active">[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const get = (k: keyof CommRuleRow) => (col[k] ? row[col[k]!] : undefined);
    const name = (get("name") ?? "").trim();
    const rate = rateOf(get("rate"));
    if (!name || !Number.isFinite(rate)) continue;
    const fee = amountOf(get("fee"));
    out.push({
      name,
      branch: branchOf(get("branch")),
      rate,
      fee: Number.isFinite(fee) ? fee : 0,
      implantsBeforeRate: yes(get("implants")),
      noNegative: yes(get("noNegative")),
      preItems: list(get("preItems")),
      labs: list(get("labs")).map((x) => x.replace(/^فواتير\s+/, "")),
      fixed: fixedItems(get("fixed")).filter((x) => Number.isFinite(x.amount)),
    });
  }
  if (!out.length) throw new Error("format");
  return out;
}

/** The uploaded rules merged into the saved ones: same name keeps its id, link and report names. */
export function mergeRules(saved: CommDoctor[], uploaded: ReturnType<typeof parseRulesWorkbook>): { doctors: CommDoctor[]; added: number; updated: number } {
  const doctors = [...saved];
  let added = 0;
  let updated = 0;
  for (const u of uploaded) {
    const at = doctors.findIndex((d) => nameKey(d.name) === nameKey(u.name));
    if (at >= 0) {
      doctors[at] = { ...doctors[at], ...u };
      updated++;
    } else {
      doctors.push({ ...u, id: newDoctorId(), pmsNames: [], active: true });
      added++;
    }
  }
  return { doctors, added, updated };
}

// --- The month's manual items as a spreadsheet ---

const KINDS = { lab: "معمل", pre: "بند قبل النسبة", implant: "زرعة (العدد)", fixed: "بند يخصم بالكامل" } as const;
const HEAD = ["الرمز", "الطبيب", "النوع", "البند", "المبلغ / العدد"];

/** The month's manual items, one row per item (pre-filled with each doctor's usual items), to fill and upload. */
export function manualWorkbook(month: CommMonth, rules: CommRules): Uint8Array {
  const rows: { cells: (string | number)[]; bold?: boolean }[] = [];
  for (const d of rules.doctors.filter((x) => x.active)) {
    const m = manualOf(month, d);
    rows.push({ cells: [d.id, d.name, "", "", ""], bold: true });
    const amountFor = (items: NamedAmount[], name: string) => items.find((x) => nameKey(x.name) === nameKey(name))?.amount ?? "";
    const labs = [...new Set([...d.labs, ...m.labs.map((x) => x.name)])];
    for (const lab of labs) rows.push({ cells: [d.id, d.name, KINDS.lab, lab, amountFor(m.labs, lab)] });
    const pre = [...new Set([...d.preItems, ...m.preItems.map((x) => x.name)])];
    for (const item of pre) rows.push({ cells: [d.id, d.name, KINDS.pre, item, amountFor(m.preItems, item)] });
    if (d.implantsBeforeRate) for (const t of rules.settings.implants) rows.push({ cells: [d.id, d.name, KINDS.implant, t.name, m.implants[t.name] ?? ""] });
    for (const f of m.fixed ?? []) rows.push({ cells: [d.id, d.name, KINDS.fixed, f.name, f.amount] });
  }
  return headerWorkbook({ sheet: `البنود ${month.month}`, headers: HEAD, widths: [12, 28, 20, 40, 16], textColumns: [0], rtl: true, rows });
}

/**
 * Reads the filled sheet: the manual items of each doctor it lists (replacing
 * theirs for the month). Unknown doctors are counted, never guessed.
 */
export function parseManualWorkbook(file: Uint8Array, rules: CommRules): { manual: Record<string, CommManual>; doctors: number; unknown: number } {
  const rows = readFirstSheet(file);
  const headerAt = rows.findIndex((r) => Object.values(r).includes("الرمز") && Object.values(r).includes("النوع"));
  if (headerAt < 0) throw new Error("format");
  const col = Object.fromEntries(Object.entries(rows[headerAt]).map(([l, t]) => [t, l]));
  const manual: Record<string, CommManual> = {};
  let unknown = 0;
  for (const row of rows.slice(headerAt + 1)) {
    const id = row[col["الرمز"]] ?? "";
    const kind = row[col["النوع"]] ?? "";
    const name = (row[col["البند"]] ?? "").trim();
    const raw = row[col["المبلغ / العدد"]];
    const doctor = rules.doctors.find((d) => d.id === id) ?? rules.doctors.find((d) => nameKey(d.name) === nameKey(row[col["الطبيب"]] ?? ""));
    if (!doctor) {
      if (kind) unknown++;
      continue;
    }
    const m = (manual[doctor.id] ??= { labs: [], implants: {}, preItems: [], fixed: [] });
    if (!kind || !name) continue;
    const amount = amountOf(raw);
    const value = Number.isFinite(amount) ? amount : 0;
    if (kind === KINDS.lab) m.labs.push({ name, amount: value });
    else if (kind === KINDS.pre) m.preItems.push({ name, amount: value });
    else if (kind === KINDS.implant) m.implants[name] = Math.max(0, Math.round(value));
    else if (kind === KINDS.fixed) m.fixed!.push({ name, amount: value });
  }
  return { manual, doctors: Object.keys(manual).length, unknown };
}

// --- The clinic system's reports (uploaded by hand until the robot fetches them) ---

const key = (v: string) => v.toLowerCase().replace(/[\s_./()-]+/g, "");

/** Sums amount columns per name from a report's rows (only totals are kept, never the rows). */
function totalsBy(rows: string[][], nameTitles: string[], amountTitles: string[][]): Record<string, number[]> | null {
  const headerAt = rows.findIndex((r) => {
    const titles = r.map(key);
    return nameTitles.some((t) => titles.includes(t)) && amountTitles.every((alts) => alts.some((t) => titles.includes(t)));
  });
  if (headerAt < 0) return null;
  const titles = rows[headerAt].map(key);
  // The last column of a title (e.g. a line «Total» after a request «Total»).
  const at = (t: string) => titles.lastIndexOf(t);
  const nameCol = nameTitles.map(at).find((i) => i >= 0)!;
  const amountCols = amountTitles.map((alts) => alts.map(at).find((i) => i >= 0)!);
  const out: Record<string, number[]> = {};
  for (const row of rows.slice(headerAt + 1)) {
    const name = (row[nameCol] ?? "").trim();
    if (!name || /^(total|الإجمالي|المجموع|grand total)/i.test(name)) continue;
    const values = amountCols.map((c) => amountOf(row[c]));
    if (values.some((v) => !Number.isFinite(v))) continue;
    const t = (out[name] ??= amountCols.map(() => 0));
    values.forEach((v, i) => (t[i] = r2(t[i] + v)));
  }
  return out;
}

/** Doctors Income Report (the clinic system's export as it is): PatientNet and TaxAmount per doctor. */
export function parseIncomeReport(file: Uint8Array): Record<string, { patientNet: number; tax: number }> {
  const t = totalsBy(readAnyTable(file), ["doctor", "doctorname", "الطبيب"], [["patientnet"], ["taxamount", "taxtotal"]]);
  if (!t || !Object.keys(t).length) throw new Error("format");
  return Object.fromEntries(Object.entries(t).map(([n, [patientNet, tax]]) => [n, { patientNet, tax }]));
}

/** Released Items Report (the accounting export): the line Total per doctor. */
export function parseMaterialsReport(file: Uint8Array): Record<string, number> {
  const t = totalsBy(readAnyTable(file), ["doctor", "doctorname", "الطبيب"], [["total", "الإجمالي"]]);
  if (!t || !Object.keys(t).length) throw new Error("format");
  return Object.fromEntries(Object.entries(t).map(([n, [total]]) => [n, total]));
}

/** The month before. */
export function prevMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
