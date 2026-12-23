// Importing the old spreadsheet («بيانات المراجعين لمنصة صحة»): one sheet per floor / branch,
// typed by hand for years, so dates come as Excel day numbers, Hijri or Gregorian, with any
// separator, Arabic digits, two days in one cell ("24/3/1445و25/3/1445"), or a day alone. What
// can be read is stored as dates; what can't is kept as written (raw), never dropped.

import {
  SEHHA_TABS,
  cleanNationalId,
  gregorianOfHijri,
  isDay,
  latinDigits,
  type SehhaRequest,
  type SehhaTab,
} from "./sehhaShared";

export type ImportedRow = Omit<SehhaRequest, "id">;
export type ImportSummary = Record<SehhaTab, { rows: number; partial: number; noName: number }>;

/** The sheet's tab from its name. */
export function tabOfSheet(name: string): SehhaTab | null {
  if (/خميس|khamis/i.test(name)) return "khamis";
  if (/ثالث|3/.test(name)) return "f3";
  if (/رابع|4/.test(name)) return "f4";
  if (/خامس|5/.test(name)) return "f5";
  return null;
}

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** An Excel day number (e.g. 45201 → 2023-10-01). */
function fromSerial(v: string): string | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * DAY).toISOString().slice(0, 10);
}

/** A real day (Gregorian), from y/m/d in either calendar. */
function dayOf(y: number, m: number, d: number): string | null {
  if (y >= 1300 && y <= 1500) return gregorianOfHijri(y, m, d);
  if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1) {
    const day = ymd(y, m, d);
    return isDay(day) && new Date(`${day}T00:00:00Z`).getUTCDate() === d ? day : null;
  }
  return null;
}

/** A 2-digit year: 40–99 as Hijri 14xx, 00–39 as Gregorian 20xx. */
const fullYear = (y: number) => (y >= 100 ? y : y >= 40 ? 1400 + y : 2000 + y);

const SEP = String.raw`\s*[/.\-\\_]+\s*`;

/**
 * The dates written in a cell, in order: full ones (d/m/y or y/m/d, either calendar), several
 * days of one month ("27-28/09/2023"), day/month ones (the year from another date in the cell
 * or `year`), and Excel day numbers.
 */
export function datesIn(cell: string, near: string): string[] {
  return readDates(cell, near).days;
}

/** The nearest d/m (Gregorian) to a day: in its year, the year before or after. */
function nearest(m: number, d: number, near: string): string | null {
  const y = Number(near.slice(0, 4));
  const options = [y - 1, y, y + 1].map((yy) => dayOf(yy, m, d)).filter((x): x is string => Boolean(x));
  if (!options.length) return null;
  const t = Date.parse(near);
  return options.sort((a, b) => Math.abs(Date.parse(a) - t) - Math.abs(Date.parse(b) - t))[0];
}

/** The dates in a cell, and whether all of them were written in full (a year, or an Excel day number). */
function readDates(cell: string, near: string): { days: string[]; full: boolean } {
  const s = latinDigits(cell);
  const serial = /^\s*\d{5}(\.\d+)?\s*$/.test(s) ? fromSerial(s.trim()) : null;
  if (serial) return { days: [serial], full: true };
  const out: string[] = [];
  let full = true;
  // Several days of one month: "27-28/09/2023", "21-22-23/3/1445", "24و25/3/1445".
  const rest = s.replace(new RegExp(String.raw`(?<![\d/.\\_-])((?:\d{1,2}\s*[-و,،]\s*)+)(\d{1,2})${SEP}(\d{1,2})${SEP}(\d{4})`, "g"), (_, list: string, last: string, m: string, y: string) => {
    for (const d of [...(list.match(/\d{1,2}/g) ?? []), last]) {
      const day = dayOf(Number(y), Number(m), Number(d));
      if (day) out.push(day);
    }
    return " ";
  });
  const tokens = [...rest.matchAll(new RegExp(String.raw`(?<!\d)(\d{1,4})${SEP}(\d{1,2})(?:${SEP}(\d{1,4}))?`, "g"))];
  // (y/m/d takes a day of any length; d/m/y needs a year of 2 or 4 digits.)
  const hasYear = (t: RegExpMatchArray) => t[1].length === 4 || (t[3] !== undefined && t[3].length >= 2);
  const years = tokens.filter(hasYear).map((t) => (t[1].length === 4 ? Number(t[1]) : fullYear(Number(t[3]))));
  for (const t of tokens) {
    const [a, b] = [Number(t[1]), Number(t[2])];
    let day: string | null = null;
    if (t[1].length === 4) day = t[3] ? dayOf(a, b, Number(t[3])) : null; // y/m/d
    else if (hasYear(t)) day = dayOf(fullYear(Number(t[3])), b, a); // d/m/y
    else if (years[0]) day = dayOf(years[0], b, a); // d/m with the year of another date here
    else {
      // d/m alone: the year that puts it nearest the latest day known.
      full = false;
      day = near ? nearest(b, a, near) : null;
    }
    if (day) out.push(day);
  }
  return { days: out, full };
}

/** The leave's days and kind from the leave cell (and the entry day for a day alone, e.g. "21-22-23"). */
export function parseLeave(cell: string, entry: string): { from: string; to?: string; kind: "leave" | "visit"; full: boolean } | null {
  const kind = /مشهد/.test(cell) && !/اجاز|إجاز/.test(cell) ? "visit" : "leave";
  const s = latinDigits(cell);
  const read = readDates(cell, entry);
  let days = read.days;
  let full = read.full;
  // Days of the month alone ("21-22-23", "22.0", "27 مشهد /28 اجازة"): in the entry's month,
  // or the next month for a day well before the entry's.
  if (!days.length && entry) {
    const [y, m, ed] = entry.split("-").map(Number);
    const nums = (s.replace(/[^\d.\s\-/و,،]/g, " ").match(/\d+(?:\.0+)?/g) ?? []).map((n) => Math.floor(Number(n)));
    full = false;
    if (nums.length && nums.length <= 5 && nums.every((n) => n >= 1 && n <= 31))
      days = nums
        .map((d) => (d >= ed - 7 ? dayOf(y, m, d) : m === 12 ? dayOf(y + 1, 1, d) : dayOf(y, m + 1, d)))
        .filter((d): d is string => Boolean(d));
  }
  if (!days.length) return null;
  days.sort();
  const from = days[0];
  const to = days[days.length - 1];
  const span = Math.round((Date.parse(to) - Date.parse(from)) / DAY);
  if (span > 30) return null;
  return { from, ...(to !== from ? { to } : {}), kind, full };
}

/** A birth date: d/m/y or y/m/d (either calendar), or an Excel day number. */
export function parseBirth(cell: string): { date: string; cal: "h" | "g" } | null {
  const s = latinDigits(cell).trim();
  const serial = /^\d{5}(\.\d+)?$/.test(s) ? fromSerial(s) : null;
  if (serial) return { date: serial, cal: "g" };
  const m = s.match(new RegExp(String.raw`(\d{1,4})${SEP}(\d{1,2})${SEP}(\d{1,4})`));
  if (!m) return null;
  const [y, mo, d] = m[1].length === 4 ? [Number(m[1]), Number(m[2]), Number(m[3])] : [Number(m[3]), Number(m[2]), Number(m[1])];
  const cal = y >= 1300 && y <= 1500 ? "h" : y >= 1900 && y <= 2100 ? "g" : null;
  if (!cal || mo < 1 || mo > 12 || d < 1 || d > (cal === "h" ? 30 : 31)) return null;
  if (cal === "g" && !dayOf(y, mo, d)) return null;
  return { date: ymd(y, mo, d), cal };
}

/** An ID cell, also when Excel turned it into a number (1.234567890E9). */
function parseId(cell: string): string | null {
  const s = latinDigits(cell).replace(/\s/g, "").replace(/^[^\dA-Za-z]+|[^\dA-Za-z]+$/g, "");
  if (/^\d(\.\d+)?E\+?9$/i.test(s)) {
    const n = Number(s);
    if (Number.isInteger(n) && String(n).length === 10 && s.replace(/\.|E.*$/gi, "").length >= 10) return cleanNationalId(String(n));
    return null;
  }
  return cleanNationalId(s.replace(/\.0+$/, ""));
}

/** Short stable fingerprint (FNV-1a) of a row, so importing the file again adds nothing twice. */
function fingerprint(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x811c9dc5) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

const clip = (v: string | undefined, max: number) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The workbook's sheets as requests (status «سجل سابق»), with what was read per tab. */
export function importSheets(
  sheets: { name: string; rows: Record<string, string>[] }[],
  at: string
): { requests: ImportedRow[]; summary: ImportSummary } {
  const summary = Object.fromEntries(SEHHA_TABS.map((t) => [t, { rows: 0, partial: 0, noName: 0 }])) as ImportSummary;
  const requests: ImportedRow[] = [];
  for (const sheet of sheets) {
    const tab = tabOfSheet(sheet.name);
    if (!tab) continue;
    const head = sheet.rows.findIndex((r) => Object.values(r).some((v) => /اسم المريض/.test(v)));
    if (head < 0) continue;
    const col: Record<string, string> = {};
    for (const [letter, title] of Object.entries(sheet.rows[head])) {
      if (/تاريخ الدخول/.test(title)) col.entry ??= letter;
      else if (/رقم الملف/.test(title)) col.fileNo ??= letter;
      else if (/اسم المريض/.test(title)) col.name ??= letter;
      else if (/الهوي/.test(title)) col.id ??= letter;
      else if (/الميلاد/.test(title)) col.birth ??= letter;
      else if (/المهن/.test(title)) col.profession ??= letter;
      else if (/جهة العمل/.test(title)) col.employer ??= letter;
      else if (/الطبيب/.test(title)) col.doctor ??= letter;
      else if (/الاجاز|الإجاز/.test(title)) col.leave ??= letter;
      else if (/مدخل/.test(title)) col.enteredBy ??= letter;
      else if (/ملاحظ/.test(title)) col.notes ??= letter;
    }
    // The first column is the entry date even when its title is something else.
    col.entry ??= "A";
    const known = new Set(Object.values(col));
    // The latest day read in full in the sheet (rows are roughly in order): it completes partial
    // dates ("21/10", "22", "21-22-23"). The entry date itself is often left empty.
    let context = "";
    let jumps: string[] = [];
    const today = at.slice(0, 10);
    const plausible = (day: string) => day >= "2015-01-01" && day <= addDays(today, 60);
    for (const r of sheet.rows.slice(head + 1)) {
      if (!Object.keys(r).length) continue;
      const name = clip(r[col.name], 80);
      const entryCell = r[col.entry] ?? "";
      const leaveCell = clip(r[col.leave], 120);
      // A day/month entry with nothing before it takes its year from the row's own leave.
      const own = !context && leaveCell ? parseLeave(leaveCell, "") : null;
      const readEntry = entryCell ? readDates(entryCell, context || (own?.full ? own.from : "")) : { days: [], full: false };
      const entry = readEntry.days[0] && plausible(readEntry.days[0]) ? readEntry.days[0] : "";
      const read = leaveCell ? parseLeave(leaveCell, entry || context) : null;
      // A leave out of range, far from its own entry date, or (with no entry date) far from the
      // days around it, is a typo such as a wrong year: kept as written. Several such rows in a
      // row agreeing with each other mean the sheet moved on: they're taken, and followed.
      const far = (day: string, from: string, days: number) => Math.abs(Date.parse(day) - Date.parse(from)) > days * DAY;
      let leave = read && plausible(read.from) && (!entry || !far(read.from, entry, 120)) ? read : null;
      if (leave && !entry && context && far(leave.from, context, 180)) {
        jumps = jumps.filter((d) => !far(d, leave!.from, 60));
        jumps.push(leave.from);
        if (jumps.length >= 5) jumps = [];
        else leave = null;
      } else if (leave) jumps = [];
      if (entry && readEntry.full) context = entry;
      else if (leave?.full) context = leave.from;
      else context ||= entry || leave?.from || "";
      if (!name) {
        summary[tab].noName += 1;
        continue;
      }
      // Without its own entry date, a request is dated by its leave (else the latest known day),
      // never later than today.
      const entryDate = entry || (leave && leave.from <= today ? leave.from : context);
      const birthCell = clip(r[col.birth], 40);
      const birth = parseBirth(birthCell);
      const idCell = clip(r[col.id], 40);
      const nationalId = parseId(idCell);
      const extra = Object.entries(r)
        .filter(([letter]) => !known.has(letter))
        .map(([, v]) => v)
        .filter((v) => !/^\d(\.\d+)?E\d+$/i.test(v));
      const notes = clip([r[col.notes], ...extra].filter(Boolean).join(" · "), 300);
      const raw: NonNullable<SehhaRequest["raw"]> = {};
      if (!entryDate && entryCell) raw.entryDate = clip(entryCell, 40);
      if (!birth && birthCell) raw.birthDate = birthCell;
      if (!leave && leaveCell) raw.leave = leaveCell;
      if (!nationalId && idCell) raw.nationalId = idCell;
      const partial = Object.keys(raw).length > 0 || !entryDate;
      const createdAt = entryDate ? `${entryDate}T09:00:00.000Z` : at;
      requests.push({
        tab,
        createdAt,
        entryDate,
        ...(r[col.fileNo] ? { fileNo: clip(latinDigits(r[col.fileNo]).replace(/\.0+$/, ""), 20) } : {}),
        patientName: name,
        nationalId: nationalId ?? "",
        birthDate: birth?.date ?? "",
        birthCal: birth?.cal ?? "h",
        ...(r[col.profession] ? { profession: clip(r[col.profession], 60) } : {}),
        ...(r[col.employer] ? { employer: clip(r[col.employer], 80) } : {}),
        doctor: clip(r[col.doctor], 60) || "—",
        kind: leave?.kind ?? (/مشهد/.test(leaveCell) ? "visit" : "leave"),
        leaveFrom: leave?.from ?? "",
        ...(leave?.to ? { leaveTo: leave.to } : {}),
        enteredBy: clip(r[col.enteredBy], 60) || "—",
        ...(notes ? { notes } : {}),
        status: "archived",
        history: [],
        importKey: fingerprint([tab, name, idCell, birthCell, leaveCell, entryCell, r[col.fileNo] ?? ""].join("|")),
        ...(Object.keys(raw).length ? { raw } : {}),
      });
      summary[tab].rows += 1;
      if (partial) summary[tab].partial += 1;
    }
  }
  return { requests, summary };
}
