// What the Sehha requests' pages share with the browser: the tabs, types and statuses of a
// request, and the checks on what is typed (the store itself is lib/sehha.ts, server only).

export const SEHHA_TABS = ["f3", "f4", "f5", "khamis"] as const;
export type SehhaTab = (typeof SEHHA_TABS)[number];

/** Each branch keeps its own record: Abha by floor, Khamis as one. */
export const SEHHA_BRANCHES = ["abha", "khamis"] as const;
export type SehhaBranch = (typeof SEHHA_BRANCHES)[number];
export const BRANCH_TABS: Record<SehhaBranch, SehhaTab[]> = { abha: ["f3", "f4", "f5"], khamis: ["khamis"] };
export const branchOfTab = (tab: SehhaTab): SehhaBranch => (tab === "khamis" ? "khamis" : "abha");
/** The branch a page address asks for (?branch=), if it is one. */
export const sehhaBranch = (v: string | null | undefined): SehhaBranch | undefined => SEHHA_BRANCHES.find((b) => b === v);

/** leave: a sick leave (إجازة مرضية); visit: a visit note (مشهد مراجعة). */
export const SEHHA_KINDS = ["leave", "visit"] as const;
export type SehhaKind = (typeof SEHHA_KINDS)[number];

/**
 * In the order a request goes through: new, waiting for the doctor or sent back for a fix, uploaded
 * to the Sehha platform, then completed (issued). archived: imported from the old spreadsheet.
 */
export const SEHHA_STATUSES = ["new", "doctor", "fix", "uploaded", "issued", "rejected", "archived"] as const;
export type SehhaStatus = (typeof SEHHA_STATUSES)[number];
/** Statuses where whoever entered the request may still change it. */
export const SEHHA_EDITABLE: SehhaStatus[] = ["new", "fix"];

export type SehhaFile = { requests: SehhaRequest[] };

export type SehhaHistory = { at: string; by: string; status?: SehhaStatus; note?: string; edit?: boolean };

export const SEHHA_RELATIONS = ["father", "mother", "spouse", "child", "sibling", "other"] as const;
export type SehhaRelation = (typeof SEHHA_RELATIONS)[number];
export type SehhaCompanion = {
  name: string;
  nationalId: string;
  relation?: SehhaRelation;
  /** YYYY-MM-DD in its own calendar. */
  birthDate?: string;
  birthCal?: "h" | "g";
  profession?: string;
  employer?: string;
};

export type SehhaRequest = {
  id: string;
  tab: SehhaTab;
  createdAt: string;
  updatedAt?: string;
  /** تاريخ الدخول, YYYY-MM-DD. */
  entryDate: string;
  fileNo?: string;
  patientName: string;
  /** National ID / iqama (10 digits), or a passport number. */
  nationalId: string;
  /** YYYY-MM-DD in its own calendar. */
  birthDate: string;
  birthCal: "h" | "g";
  profession?: string;
  employer?: string;
  doctor: string;
  kind: SehhaKind;
  /** YYYY-MM-DD (Gregorian); `leaveTo` for a leave of more than a day. */
  leaveFrom: string;
  leaveTo?: string;
  /** Who comes with the patient (a child's parent…), when they need a leave or a note too. */
  companion?: SehhaCompanion;
  /** اسم مدخل البيانات. */
  enteredBy: string;
  notes?: string;
  status: SehhaStatus;
  history: SehhaHistory[];
  /** Imported from the old spreadsheet (its key, so importing the file again adds nothing twice). */
  importKey?: string;
  /** Imported cells that couldn't be read as dates or an ID, kept as written (the field is then empty). */
  raw?: { entryDate?: string; birthDate?: string; leave?: string; nationalId?: string };
  /** Imported dates that weren't written in full, worked out from the rows around them. */
  approx?: { entryDate?: true; leave?: true };
};

/** The doctors to choose from, by name: everyone in the coordination directory (also those hidden on
 * the website) and everyone on the website; only a doctor taken off both is left out. */
export function sehhaDoctors(doctors: { nameAr: string; nameEn: string; active: boolean; showInDirectory?: boolean }[], locale: "ar" | "en"): string[] {
  return doctors
    .filter((d) => d.active || d.showInDirectory !== false)
    .map((d) => (locale === "ar" ? d.nameAr : d.nameEn))
    .sort((a, b) => a.localeCompare(b, locale));
}

/** How far back the staff link shows requests (the supervisor and the control panel see all). */
export const STAFF_DAYS = 30;

// --- Checking what is typed ---

/** Arabic / Persian digits → 0-9. */
export const latinDigits = (v: string) =>
  v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

/**
 * A national ID or iqama: 10 digits starting with 1 (citizen) or 2 (resident). Anything with
 * letters is taken as a passport number (5–20 letters and digits). Null if it's neither.
 */
export function cleanNationalId(v: string): string | null {
  const s = latinDigits(v).replace(/[\s-]/g, "").toUpperCase();
  if (/^\d+$/.test(s)) return /^[12]\d{9}$/.test(s) ? s : null;
  return /^[A-Z0-9]{5,20}$/.test(s) && /[A-Z]/.test(s) ? s : null;
}

/**
 * A birth date typed as day/month/year or year/month/day (any separator, Arabic digits too):
 * a Hijri year (1300–1500) or a Gregorian one (1900–2100). Null if it isn't a real date.
 */
export function cleanBirthDate(v: string): { date: string; cal: "h" | "g" } | null {
  const parts = latinDigits(v).match(/\d+/g);
  if (!parts || parts.length !== 3) return null;
  const n = parts.map(Number);
  // The year (4 digits) first or last.
  const [y, m, d] = parts[0].length === 4 ? [n[0], n[1], n[2]] : parts[2].length === 4 ? [n[2], n[1], n[0]] : [0, 0, 0];
  if (!y) return null;
  const cal = y >= 1300 && y <= 1500 ? "h" : y >= 1900 && y <= 2100 ? "g" : null;
  if (!cal || m < 1 || m > 12 || d < 1) return null;
  if (cal === "h" ? d > 30 : d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return { date: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, cal };
}

export const isDay = (v: string | undefined): v is string => /^\d{4}-\d{2}-\d{2}$/.test(v ?? "") && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** A Gregorian day in Hijri (Umm al-Qura), e.g. 1446/06/12. */
export function hijriOf(day: string): string {
  if (!isDay(day)) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).formatToParts(
      new Date(`${day}T12:00:00Z`)
    );
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}/${get("month")}/${get("day")}`;
  } catch {
    return "";
  }
}

// --- A request as typed in the form ---

export type SehhaInput = {
  tab: string;
  entryDate: string;
  fileNo?: string;
  patientName: string;
  nationalId: string;
  birthDate: string;
  profession?: string;
  employer?: string;
  doctor: string;
  kind: string;
  leaveFrom: string;
  leaveTo?: string;
  enteredBy: string;
  notes?: string;
  companion?: { name: string; nationalId: string; relation?: string; birthDate?: string; profession?: string; employer?: string };
};

export type SehhaField =
  | "patientName"
  | "nationalId"
  | "birthDate"
  | "doctor"
  | "leave"
  | "leaveTo"
  | "enteredBy"
  | "editor"
  | "entryDate"
  | "companionName"
  | "companionId"
  | "companionBirth";

type Fields = Omit<SehhaRequest, "id" | "createdAt" | "updatedAt" | "status" | "history">;

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The form's values cleaned and checked: the request's fields, or the first field that's wrong.
 * `old`: a record from the old spreadsheet, which can be years old and not say how long the leave was or who entered it.
 */
export function checkSehhaInput(input: SehhaInput, today: string, old = false): { ok: true; value: Fields } | { ok: false; field: SehhaField } {
  const tab = SEHHA_TABS.find((t) => t === input.tab);
  const kind = SEHHA_KINDS.find((k) => k === input.kind) ?? "leave";
  const entryDate = text(input.entryDate, 10);
  const past = old ? 366 * 10 : 366;
  if (!tab || !isDay(entryDate) || dayDiff(today, entryDate) > 1 || dayDiff(entryDate, today) > past) return { ok: false, field: "entryDate" };
  const patientName = text(input.patientName, 80);
  if (patientName.split(" ").length < 2 || patientName.length < 5) return { ok: false, field: "patientName" };
  const nationalId = cleanNationalId(String(input.nationalId ?? ""));
  if (!nationalId) return { ok: false, field: "nationalId" };
  const birth = cleanBirthDate(String(input.birthDate ?? ""));
  if (!birth) return { ok: false, field: "birthDate" };
  const doctor = text(input.doctor, 60);
  if (doctor.length < 2) return { ok: false, field: "doctor" };
  const leaveFrom = text(input.leaveFrom, 10);
  const leaveTo = kind === "leave" ? text(input.leaveTo, 10) : "";
  if (!isDay(leaveFrom) || dayDiff(today, leaveFrom) > 366 || dayDiff(leaveFrom, today) > past) return { ok: false, field: "leave" };
  // A sick leave has both ends (the same day for one day).
  if (kind === "leave" && !leaveTo && !old) return { ok: false, field: "leaveTo" };
  if (leaveTo && (!isDay(leaveTo) || dayDiff(leaveFrom, leaveTo) < 0 || dayDiff(leaveFrom, leaveTo) > 29)) return { ok: false, field: "leave" };
  const profession = text(input.profession, 60);
  const employer = text(input.employer, 80);
  let companion: SehhaCompanion | undefined;
  if (input.companion) {
    const c = input.companion;
    const name = text(c.name, 80);
    if (name.split(" ").length < 2 || name.length < 5) return { ok: false, field: "companionName" };
    const id = cleanNationalId(String(c.nationalId ?? ""));
    if (!id || id === nationalId) return { ok: false, field: "companionId" };
    const born = String(c.birthDate ?? "").trim() ? cleanBirthDate(String(c.birthDate)) : undefined;
    if (born === null) return { ok: false, field: "companionBirth" };
    const relation = SEHHA_RELATIONS.find((x) => x === c.relation);
    const job = text(c.profession, 60);
    const work = text(c.employer, 80);
    companion = {
      name,
      nationalId: id,
      ...(relation ? { relation } : {}),
      ...(born ? { birthDate: born.date, birthCal: born.cal } : {}),
      ...(job ? { profession: job } : {}),
      ...(work ? { employer: work } : {}),
    };
  }
  const enteredBy = text(input.enteredBy, 60);
  if (enteredBy.length < 2 && !old) return { ok: false, field: "enteredBy" };
  const fileNo = latinDigits(text(input.fileNo, 20));
  const notes = text(input.notes, 300);
  return {
    ok: true,
    value: {
      tab,
      entryDate,
      ...(fileNo ? { fileNo } : {}),
      patientName,
      nationalId,
      birthDate: birth.date,
      birthCal: birth.cal,
      ...(profession ? { profession } : {}),
      ...(employer ? { employer } : {}),
      doctor,
      kind,
      leaveFrom,
      ...(leaveTo && leaveTo !== leaveFrom ? { leaveTo } : {}),
      ...(companion ? { companion } : {}),
      enteredBy,
      ...(notes ? { notes } : {}),
    },
  };
}

/** The name of whoever makes a change, or null when it isn't written. */
export function personName(v: unknown): string | null {
  const name = text(v, 60);
  return name.length >= 2 ? name : null;
}

/** Who last changed a request after it was entered, and when. */
export const lastChange = (r: Pick<SehhaRequest, "history" | "importKey">): SehhaHistory | undefined => (r.importKey ? r.history : r.history.slice(1)).at(-1);

/** A Hijri date (Umm al-Qura) as a Gregorian day YYYY-MM-DD, or null if it isn't one. */
export function gregorianOfHijri(y: number, m: number, d: number): string | null {
  if (y < 1300 || y > 1500 || m < 1 || m > 12 || d < 1 || d > 30) return null;
  // An estimate (the Hijri year is ~354.37 days, from 16 July 622), then the exact day nearby.
  const approx = Date.UTC(622, 6, 16) + ((y - 1) * 354.367 + (m - 1) * 29.53 + (d - 1)) * 86_400_000;
  const target = `${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
  for (let k = 0; k <= 40; k++)
    for (const sign of k ? [1, -1] : [1]) {
      const day = new Date(approx + sign * k * 86_400_000).toISOString().slice(0, 10);
      if (hijriOf(day) === target) return day;
    }
  return null;
}
