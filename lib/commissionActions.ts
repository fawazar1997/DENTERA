"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionUser, type AdminUser } from "./auth";
import { canUseSection } from "./adminRoles";
import { defaultLocale, isLocale, localePath } from "./i18n";
import { logActivity } from "./activity";
import { getDoctors } from "./db";
import { officialDoctor, partnerDoctor } from "./financeNames";
import { readMonthAgg } from "./finance";
import { riyadhDate } from "./financeMetrics";
import {
  calculate,
  fixedItems,
  isMonth,
  mergeRules,
  nameKey,
  newDoctorId,
  newDoctorKey,
  parseIncomeReport,
  parseManualWorkbook,
  parseMaterialsReport,
  parseRulesWorkbook,
  prevMonth,
  readMonth,
  readMonths,
  readRules,
  saveMonth,
  saveRules,
  type CommDoctor,
  type CommManual,
  type CommRules,
  type NamedAmount,
} from "./commissions";

// Control Panel → نسب الأطباء (the admin and the finance account).

const SECTION = "/commissions";

async function requireCommissions(): Promise<AdminUser> {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !canUseSection(user, SECTION)) throw new Error("Unauthorized");
  return user;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (v: FormDataEntryValue | null) => {
  const text = String(v ?? "").replace(/[,\s٬%]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const n = Number(text);
  return text !== "" && Number.isFinite(n) ? n : null;
};
const lines = (v: string) =>
  v
    .split(/[\n،;]+|,(?!\d)/)
    .map((x) => x.trim())
    .filter(Boolean);

function back(f: FormData, query: string): never {
  const locale = str(f, "locale");
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/commissions?${query}`));
}

function fileOf(f: FormData, name = "file"): File | null {
  const file = f.get(name);
  return file instanceof File && file.size > 0 && file.size <= 10 * 1024 * 1024 ? file : null;
}

/** Every doctor name seen in the reports: the commission months and the last months of sales. */
export async function seenReportNames(): Promise<string[]> {
  const names = new Set<string>();
  for (const m of (await readMonths()).slice(-6)) {
    const month = await readMonth(m);
    Object.keys(month.income?.byName ?? {}).forEach((n) => names.add(n));
    Object.keys(month.materials?.byName ?? {}).forEach((n) => names.add(n));
  }
  let month = riyadhDate().slice(0, 7);
  for (let i = 0; i < 3; i++, month = prevMonth(month)) {
    const agg = await readMonthAgg(month).catch(() => undefined);
    for (const branches of Object.values(agg?.days ?? {}))
      for (const day of Object.values(branches ?? {})) Object.keys(day?.byDoctor ?? {}).forEach((n) => names.add(n));
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** Links each doctor with no report names to the names that are theirs (same name, or the same official doctor). */
async function autoLink(rules: CommRules): Promise<number> {
  const [names, official] = await Promise.all([seenReportNames(), getDoctors()]);
  const taken = new Set(rules.doctors.flatMap((d) => d.pmsNames.map(nameKey)));
  let linked = 0;
  for (const d of rules.doctors) {
    if (d.pmsNames.length) continue;
    const doc = partnerDoctor(d.name, official);
    const mine = names.filter((n) => !taken.has(nameKey(n)) && (nameKey(n) === nameKey(d.name) || (doc && officialDoctor(n, official)?.id === doc.id)));
    if (mine.length) {
      d.pmsNames = mine;
      mine.forEach((n) => taken.add(nameKey(n)));
      linked++;
    }
  }
  return linked;
}

// --- Rules ---

export async function uploadRulesAction(f: FormData) {
  const user = await requireCommissions();
  const file = fileOf(f);
  if (!file) back(f, "tab=rules&error=file");
  let uploaded;
  try {
    uploaded = parseRulesWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch {
    back(f, "tab=rules&error=format");
  }
  const rules = await readRules();
  const { doctors, added, updated } = mergeRules(rules.doctors, uploaded);
  rules.doctors = doctors;
  await autoLink(rules);
  await saveRules(rules);
  await logActivity(user, SECTION, "upload", `${added + updated}`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `tab=rules&saved=rules&added=${added}&updated=${updated}`);
}

export async function saveDoctorAction(f: FormData) {
  const user = await requireCommissions();
  const rules = await readRules();
  const id = str(f, "id");
  const existing = rules.doctors.find((d) => d.id === id);
  const name = str(f, "name").slice(0, 80);
  const rate = num(f.get("rate"));
  if (!name || rate === null || rate < 0 || rate > 100) back(f, `tab=rules&error=fields${id ? `&edit=${id}` : ""}`);
  const doctor: CommDoctor = {
    id: existing?.id ?? newDoctorId(),
    name,
    branch: str(f, "branch") === "khamis" ? "khamis" : "abha",
    rate: rate! / 100,
    fee: Math.max(0, num(f.get("fee")) ?? 0),
    implantsBeforeRate: f.get("implants") === "on",
    noNegative: f.get("noNegative") === "on",
    preItems: lines(str(f, "preItems")),
    labs: lines(str(f, "labs")),
    fixed: fixedItems(str(f, "fixed").replace(/\n/g, "،")).filter((x) => Number.isFinite(x.amount)),
    pmsNames: f.getAll("pmsNames").map(String).filter(Boolean),
    key: existing?.key,
    active: f.get("active") === "on",
  };
  rules.doctors = existing ? rules.doctors.map((d) => (d.id === id ? doctor : d)) : [...rules.doctors, doctor];
  await saveRules(rules);
  await logActivity(user, SECTION, existing ? "update" : "create", name);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `tab=rules&saved=doctor`);
}

export async function deleteDoctorAction(f: FormData) {
  const user = await requireCommissions();
  const rules = await readRules();
  const doctor = rules.doctors.find((d) => d.id === str(f, "id"));
  if (!doctor) back(f, "tab=rules");
  rules.doctors = rules.doctors.filter((d) => d.id !== doctor.id);
  await saveRules(rules);
  await logActivity(user, SECTION, "delete", doctor.name);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, "tab=rules&saved=deleted");
}

export async function saveCommSettingsAction(f: FormData) {
  const user = await requireCommissions();
  const rules = await readRules();
  const share = num(f.get("materialsShare"));
  if (share !== null && share >= 0 && share <= 100) rules.settings.materialsShare = share / 100;
  const implants = fixedItems(str(f, "implants").replace(/\n/g, "،")).filter((x) => Number.isFinite(x.amount) && x.amount > 0);
  if (implants.length) rules.settings.implants = implants;
  await saveRules(rules);
  await logActivity(user, SECTION, "settings", undefined);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, "tab=rules&saved=settings");
}

/** Creates (or replaces, revoking the old one) a doctor's private link. */
export async function doctorLinkAction(f: FormData) {
  const user = await requireCommissions();
  const rules = await readRules();
  const doctor = rules.doctors.find((d) => d.id === str(f, "id"));
  if (!doctor) back(f, "tab=links");
  doctor.key = newDoctorKey();
  await saveRules(rules);
  await logActivity(user, SECTION, "link", doctor.name);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `tab=links&saved=link#d-${doctor.id}`);
}

// --- A month ---

function monthOf(f: FormData): string {
  const month = str(f, "month");
  if (!isMonth(month)) back(f, "error=month");
  return month;
}

/** A Doctors Income Report or Released Items Report, uploaded by hand: only totals per doctor are kept. */
export async function uploadReportAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const kind = str(f, "kind") === "materials" ? "materials" : "income";
  const file = fileOf(f);
  if (!file) back(f, `month=${month}&error=file`);
  const data = await readMonth(month);
  if (data.approved) back(f, `month=${month}&error=approved`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const at = new Date().toISOString();
  try {
    if (kind === "income") data.income = { source: "upload", at, byName: parseIncomeReport(bytes) };
    else data.materials = { source: "upload", at, byName: parseMaterialsReport(bytes) };
  } catch {
    back(f, `month=${month}&error=report`);
  }
  await saveMonth(data);
  const rules = await readRules();
  if (await autoLink(rules)) await saveRules(rules);
  await logActivity(user, SECTION, "upload", `${month} ${kind}`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=${kind}`);
}

const pairs = (f: FormData, prefix: string): NamedAmount[] => {
  const out: NamedAmount[] = [];
  for (let i = 0; i < 40; i++) {
    const name = str(f, `${prefix}-name-${i}`);
    const amount = num(f.get(`${prefix}-amt-${i}`));
    if (name && amount !== null) out.push({ name: name.slice(0, 80), amount });
  }
  return out;
};

export async function saveManualAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const rules = await readRules();
  const doctor = rules.doctors.find((d) => d.id === str(f, "id"));
  if (!doctor) back(f, `month=${month}`);
  const data = await readMonth(month);
  if (data.approved) back(f, `month=${month}&error=approved`);
  const implants: Record<string, number> = {};
  for (const t of rules.settings.implants) {
    const n = num(f.get(`imp-${t.name}`));
    if (n !== null && n > 0) implants[t.name] = Math.round(n);
  }
  const manual: CommManual = {
    labs: pairs(f, "lab"),
    preItems: pairs(f, "pre"),
    implants,
    fixed: pairs(f, "fix"),
    note: str(f, "note").slice(0, 300) || undefined,
    updatedAt: new Date().toISOString(),
  };
  data.manual[doctor.id] = manual;
  await saveMonth(data);
  await logActivity(user, SECTION, "update", `${month} ${doctor.name}`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=manual&open=${doctor.id}#d-${doctor.id}`);
}

export async function uploadManualAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const file = fileOf(f);
  if (!file) back(f, `month=${month}&error=file`);
  const [data, rules] = await Promise.all([readMonth(month), readRules()]);
  if (data.approved) back(f, `month=${month}&error=approved`);
  let parsed;
  try {
    parsed = parseManualWorkbook(new Uint8Array(await file.arrayBuffer()), rules);
  } catch {
    back(f, `month=${month}&error=format`);
  }
  const at = new Date().toISOString();
  for (const [id, m] of Object.entries(parsed.manual)) data.manual[id] = { ...m, note: data.manual[id]?.note, updatedAt: at };
  await saveMonth(data);
  await logActivity(user, SECTION, "upload", `${month} ${parsed.doctors}`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=manualfile&n=${parsed.doctors}&unknown=${parsed.unknown}`);
}

/** Freezes the month: every active doctor's lines as they are now (later rule edits never change it). */
export async function approveMonthAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const [data, rules] = await Promise.all([readMonth(month), readRules()]);
  if (data.approved) back(f, `month=${month}`);
  if (!data.income) back(f, `month=${month}&error=noincome`);
  const lines = Object.fromEntries(rules.doctors.filter((d) => d.active).map((d) => [d.id, calculate(d, data, rules)]));
  data.approved = { at: new Date().toISOString(), by: user, lines };
  await saveMonth(data);
  await logActivity(user, SECTION, "update", `${month} approved`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=approved`);
}

export async function unapproveMonthAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const data = await readMonth(month);
  if (Object.keys(data.payments).length) back(f, `month=${month}&error=paid`);
  delete data.approved;
  await saveMonth(data);
  await logActivity(user, SECTION, "update", `${month} unapprove`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=unapproved`);
}

/** «تم الصرف»: one doctor, or every approved doctor with an amount due. */
export async function markPaidAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const data = await readMonth(month);
  if (!data.approved) back(f, `month=${month}&error=notapproved`);
  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "paidOn")) ? str(f, "paidOn") : riyadhDate();
  const ref = str(f, "ref").slice(0, 80) || undefined;
  const ids = str(f, "id") ? [str(f, "id")] : Object.keys(data.approved.lines);
  let n = 0;
  for (const id of ids) {
    const line = data.approved.lines[id];
    if (!line || line.net <= 0 || data.payments[id]) continue;
    data.payments[id] = { paidOn, amount: line.net, ref, by: user };
    n++;
  }
  await saveMonth(data);
  await logActivity(user, SECTION, "update", `${month} paid ${n}`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=paid&n=${n}`);
}

export async function unmarkPaidAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const data = await readMonth(month);
  delete data.payments[str(f, "id")];
  await saveMonth(data);
  await logActivity(user, SECTION, "update", `${month} unpaid`);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=unpaid`);
}

/** Links an unlinked report name to a doctor (from the month page). */
export async function linkNameAction(f: FormData) {
  const user = await requireCommissions();
  const month = monthOf(f);
  const rules = await readRules();
  const doctor = rules.doctors.find((d) => d.id === str(f, "id"));
  const name = str(f, "name");
  if (!doctor || !name) back(f, `month=${month}`);
  if (!doctor.pmsNames.some((n) => nameKey(n) === nameKey(name))) doctor.pmsNames.push(name);
  await saveRules(rules);
  await logActivity(user, SECTION, "update", doctor.name);
  revalidatePath("/[locale]/admin/commissions", "page");
  back(f, `month=${month}&saved=linked`);
}
