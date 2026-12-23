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
export type ImportSummary = Record<SehhaTab, { rows: number; partial: number; /** Leave dates worked out from the rows around them. */ guessed: number; noName: number }>;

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

const MONTHS: [RegExp, number][] = [
  [/يناير/g, 1], [/فبراير/g, 2], [/مارس/g, 3], [/[اأإ]بريل/g, 4], [/مايو/g, 5], [/يونيو|يونيه/g, 6],
  [/يوليو|يوليه/g, 7], [/[اأ]غسطس/g, 8], [/سبتمبر/g, 9], [/[اأ]كتوبر/g, 10], [/نوفمبر/g, 11], [/ديسمبر|ديمسبر/g, 12],
];

/** A day as written: its month and year only when they were. */
type Part = { d: number; m?: number; y?: number };
/** One way to read a cell. `guess`: something had to be assumed (a swapped or missing month). */
type Reading = { parts: Part[]; guess: boolean };

/**
 * The ways a date cell can be read. Excel day numbers are also read with day and month swapped
 * (a sheet in the American format turns 5/9 into 9 May), and 9.1 also as 9.10 (Excel drops the zero).
 */
export function readings(cell: string): Reading[] {
  let s = latinDigits(cell).trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const day = fromSerial(s);
    if (!day) return [];
    const [y, m, d] = day.split("-").map(Number);
    const out: Reading[] = [{ parts: [{ y, m, d }], guess: false }];
    if (d <= 12 && d !== m) out.push({ parts: [{ y, m: d, d: m }], guess: true });
    return out;
  }
  s = s.replace(/^(\d{1,2})\.0+$/, "$1");
  if (/^\d{1,2}\.1$/.test(s)) {
    const d = Number(s.split(".")[0]);
    return [{ parts: [{ d, m: 1 }], guess: true }, { parts: [{ d, m: 10 }], guess: true }];
  }
  // Durations aren't days ("3 ايام"); month names become a mark after their day.
  s = s.replace(/\d+\s*(?:[اأ]يام|يوم|شهر|[اأ]شهر)/g, " ");
  for (const [name, m] of MONTHS) s = s.replace(name, `#${m} `);
  if (/\d{5,}/.test(s)) return [];

  const parts: Part[] = [];
  let dash = false; // "9-10": two days, or the 9th of October
  for (let at = 0; at < s.length; ) {
    const rest = s.slice(at);
    let m = rest.match(/^(\d{4})\s*([/.\-\\_])+\s*(\d{1,2})\s*[/.\-\\_]+\s*(\d{1,2})(?!\d)/);
    if (m && Number(m[3]) <= 12) {
      parts.push({ y: Number(m[1]), m: Number(m[3]), d: Number(m[4]) });
      at += m[0].length;
      continue;
    }
    m = rest.match(/^(\d{1,2})\s*([/.\-\\_])\s*(\d{1,2})\s*\2\s*(\d{4}|\d{2})(?!\d)/);
    if (m && Number(m[3]) >= 1 && Number(m[3]) <= 12) {
      const [a, b, c] = [Number(m[1]), Number(m[3]), Number(m[4])];
      const y = m[4].length === 4 ? c : c >= 22 && c <= 30 ? 2000 + c : c >= 44 && c <= 50 ? 1400 + c : 0;
      // (9-10-11 is three days, not a date.)
      if (y && !(m[4].length === 2 && b === a + 1 && c === b + 1)) {
        parts.push({ y, m: b, d: a });
        at += m[0].length;
        continue;
      }
    }
    m = rest.match(/^(\d{1,2})\s*[/.\\_]\s*(\d{1,2})(?!\d)/);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
      parts.push({ d: Number(m[1]), m: Number(m[2]) });
      at += m[0].length;
      continue;
    }
    m = rest.match(/^(\d{1,2})(?!\d)(\s*#(\d{1,2}))?/);
    if (m) {
      parts.push({ d: Number(m[1]), ...(m[3] ? { m: Number(m[3]) } : {}) });
      at += m[0].length;
      if (/^\s*-/.test(s.slice(at))) dash = true;
      continue;
    }
    m = rest.match(/^\d+/);
    at += m ? m[0].length : 1;
  }
  if (!parts.length || parts.length > 8 || parts.some((p) => p.d < 1 || p.d > 31)) return [];
  const full = parts.some((p) => p.y) && parts.every((p, i) => p.y || parts.slice(i).some((q) => q.y));
  const out: Reading[] = [{ parts, guess: !full }];
  if (dash && parts.length === 2 && !parts[0].m && !parts[1].m && parts[1].d <= 12) out.push({ parts: [{ d: parts[0].d, m: parts[1].d }], guess: true });
  return out;
}

const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/** The days a reading means, taking what isn't written (month, year) nearest to a day. */
function resolve(r: Reading, near: string): { from: string; to: string } | null {
  // A month or year written once, at the end, is every day's ("27-28/09/2023").
  const parts = r.parts.map((p) => ({ ...p }));
  const inherited = parts.map(() => false);
  for (let i = parts.length - 2; i >= 0; i--) {
    if (!parts[i].m && parts[i + 1].m) {
      inherited[i] = true;
      parts[i].m = parts[i + 1].m;
      parts[i].y ??= parts[i + 1].y;
      if (parts[i].d > parts[i + 1].d) {
        // "30-1/10": the 30th is in the month before.
        parts[i].m = parts[i].m! - 1;
        if (!parts[i].m) {
          parts[i].m = 12;
          if (parts[i].y) parts[i].y! -= 1;
        }
      }
    } else if (parts[i].m && !parts[i].y && parts[i + 1].y) parts[i].y = parts[i].m! > parts[i + 1].m! ? parts[i + 1].y! - 1 : parts[i + 1].y;
  }
  const days: string[] = [];
  for (const p of parts) {
    const ref = days.length ? days[days.length - 1] : near;
    let options: (string | null)[];
    if (p.y && p.m) options = [dayOf(p.y, p.m, p.d)];
    else {
      const [y, m] = ref.split("-").map(Number);
      options = p.m
        ? [y - 1, y, y + 1].map((yy) => dayOf(yy, p.m!, p.d))
        : [-1, 0, 1].map((k) => {
            const mm = new Date(Date.UTC(y, m - 1 + k, 1));
            return dayOf(mm.getUTCFullYear(), mm.getUTCMonth() + 1, p.d);
          });
      // After the first, a day alone comes on or after the one before it ("30-31-1").
      if (days.length && !p.m) options = options.filter((o) => o && o >= ref);
    }
    const best = options.filter((o): o is string => Boolean(o)).sort((a, b) => gap(a, ref) - gap(b, ref))[0];
    if (!best) return null;
    days.push(best);
  }
  const sorted = [...days].sort();
  const from = sorted[0];
  const to = sorted[sorted.length - 1];
  return gap(from, to) > 30 ? null : { from, to };
}

/** Beyond this a date says nothing about its row's place in time (a typo). */
const FAR = 45;

/**
 * When each row was entered, from every date in the sheet at once: rows were added in order, so
 * the days follow one line that never goes back. The line closest to all the readings is found
 * (dynamic programming over days), so typos and swapped months don't drag it.
 */
export function timeline(rows: { readings: Reading[] }[], first: string, last: string): string[] {
  const n = Math.round(gap(first, last)) + 1;
  const days = Array.from({ length: n }, (_, i) => addDays(first, i));
  const index = (d: string) => Math.round((Date.parse(d) - Date.parse(first)) / DAY);
  // What each distinct reading costs on every day (many rows share one, e.g. "23").
  const costs = new Map<string, Float64Array>();
  const costOf = (r: Reading) => {
    const key = `${r.guess ? "?" : ""}${r.parts.map((x) => `${x.d}/${x.m ?? ""}/${x.y ?? ""}`).join("-")}`;
    let c = costs.get(key);
    if (!c) {
      c = new Float64Array(n).fill(FAR);
      const full = r.parts.some((x) => x.y);
      // A swapped reading is a little less likely; a day alone says less than a dated one.
      const extra = full && r.guess ? 3 : 0;
      const weight = r.parts.some((x) => x.m) ? 1 : 0.4;
      // Every day it could be along the line (one, or one a month or year), then the distance to them.
      const step = full ? n : 10;
      const at = new Set<number>();
      for (let t = 0; t < n + step - 1; t += step) {
        const day = resolve(r, days[Math.min(t, n - 1)])?.from;
        if (day) at.add(Math.round((Date.parse(day) - Date.parse(first)) / DAY));
      }
      for (const d of at)
        for (let t = Math.max(0, d - 120); t < Math.min(n, d + 121); t++) c[t] = Math.min(c[t], Math.abs(d - t) * weight + extra);
      costs.set(key, c);
    }
    return c;
  };
  let prev = new Float64Array(n);
  const back: Int32Array[] = [];
  for (const row of rows) {
    const options = row.readings.map(costOf);
    const next = new Float64Array(n);
    const from = new Int32Array(n);
    let best = 0; // the best day so far for the row before: never after this row's
    for (let t = 0; t < n; t++) {
      if (prev[t] < prev[best]) best = t;
      let cost = options.length ? FAR : 0;
      for (const o of options) if (o[t] < cost) cost = o[t];
      next[t] = prev[best] + cost;
      from[t] = best;
    }
    back.push(from);
    prev = next;
  }
  let t = 0;
  for (let k = 0; k < n; k++) if (prev[k] < prev[t]) t = k;
  const out: string[] = new Array(rows.length);
  for (let i = rows.length - 1; i >= 0; i--) {
    out[i] = days[t];
    t = back[i][t];
  }
  return out;
}

export type LeaveRead = { from: string; to?: string; /** Worked out from the rows around it, not written in full. */ guess: boolean };

/** A leave cell's days, given when its row was entered; null when no reading fits. */
export function readLeave(cell: string, near: string): LeaveRead | null {
  const fits = readings(cell)
    .map((r) => ({ r, days: resolve(r, near) }))
    .filter((x): x is { r: Reading; days: { from: string; to: string } } => Boolean(x.days))
    .map((x) => ({ ...x, off: gap(x.days.from, near) }))
    // Written in full: a leave may be weeks off the entry. Worked out: it must sit close, or
    // the month before or after would be as likely.
    .filter((x) => x.off <= (x.r.guess ? 10 : 60))
    .sort((a, b) => Number(a.r.guess) - Number(b.r.guess) || a.off - b.off);
  if (!fits.length) return null;
  // Two different days fit about as well: not known.
  const [best, other] = fits;
  if (other && best.r.guess && (other.days.from !== best.days.from || other.days.to !== best.days.to) && other.off - best.off < 7) return null;
  // Written in full but a swap sits right on the line while it's far off: day and month were swapped.
  const swap = fits.find((x) => x.r.guess && x.off <= 7);
  const pick = !best.r.guess && best.off > 20 && swap ? swap : best;
  return { from: pick.days.from, ...(pick.days.to !== pick.days.from ? { to: pick.days.to } : {}), guess: pick.r.guess };
}

/** A birth date: d/m/y or y/m/d (either calendar), or an Excel day number. */
export function parseBirth(cell: string): { date: string; cal: "h" | "g" } | null {
  const s = latinDigits(cell).trim();
  const serial = /^\d{5}(\.\d+)?$/.test(s) ? fromSerial(s) : null;
  if (serial) return { date: serial, cal: "g" };
  const m = s.match(/(\d{1,4})\s*[/.\-\\_]+\s*(\d{1,2})\s*[/.\-\\_]+\s*(\d{1,4})/);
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
  const summary = Object.fromEntries(SEHHA_TABS.map((t) => [t, { rows: 0, partial: 0, guessed: 0, noName: 0 }])) as ImportSummary;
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
      // The last column is notes in every sheet ("اجازه", "مشهد مراجعه", "يومين"…), also where
      // its title says «اسم مدخل البيانات».
      else if (/ملاحظ|مدخل/.test(title)) col.notes ??= letter;
    }
    // The first column is the entry date even when its title is something else.
    col.entry ??= "A";
    const known = new Set(Object.values(col));
    const today = at.slice(0, 10);
    const rows = sheet.rows.slice(head + 1).filter((r) => Object.keys(r).length);
    // (A day number alone isn't an entry date.)
    const entryReadings = (r: Record<string, string>) => readings(r[col.entry] ?? "").filter((x) => x.parts.some((p) => p.m));
    const line = timeline(
      rows.map((r) => {
        // The entry date places a row best, but one without a year gives way to a full leave date.
        const entry = entryReadings(r);
        const leave = readings(clip(r[col.leave], 120));
        const dated = (list: Reading[]) => list.some((x) => x.parts.some((p) => p.y));
        return { readings: entry.length && (dated(entry) || !dated(leave)) ? entry : leave };
      }),
      addDays(today, -4 * 366),
      addDays(today, 14)
    );
    for (const [i, r] of rows.entries()) {
      const name = clip(r[col.name], 80);
      const entryCell = r[col.entry] ?? "";
      const leaveCell = clip(r[col.leave], 120);
      if (!name) {
        summary[tab].noName += 1;
        continue;
      }
      const entry = entryReadings(r).length ? readLeave(entryCell, line[i]) : null;
      const leave = leaveCell ? readLeave(leaveCell, entry?.from ?? line[i]) : null;
      // Without its own entry date, a request is placed by its leave, else by the rows around it
      // (never later than today), and marked as approximate.
      const guess = leave?.from ?? line[i];
      const entryDate = entry?.from ?? (guess > today ? today : guess);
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
      if (entryCell && (!entry || entry.guess)) raw.entryDate = clip(entryCell, 40);
      if (!birth && birthCell) raw.birthDate = birthCell;
      if (leaveCell && (!leave || leave.guess)) raw.leave = leaveCell;
      if (!nationalId && idCell) raw.nationalId = idCell;
      const approx = { ...(!entry || entry.guess ? { entryDate: true as const } : {}), ...(leave?.guess ? { leave: true as const } : {}) };
      const partial = Boolean(raw.birthDate || raw.nationalId || (raw.leave && !leave));
      // The kind is often only in the notes ("مشهد مراجعه").
      const said = `${leaveCell} ${notes}`;
      const createdAt = `${entryDate}T09:00:00.000Z`;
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
        kind: /مشهد/.test(said) && !/[اأإ]جاز/.test(said) ? "visit" : "leave",
        leaveFrom: leave?.from ?? "",
        ...(leave?.to ? { leaveTo: leave.to } : {}),
        enteredBy: "",
        ...(notes ? { notes } : {}),
        status: "archived",
        history: [],
        importKey: fingerprint([tab, name, idCell, birthCell, leaveCell, entryCell, r[col.fileNo] ?? ""].join("|")),
        ...(Object.keys(raw).length ? { raw } : {}),
        ...(Object.keys(approx).length ? { approx } : {}),
      });
      summary[tab].rows += 1;
      if (partial) summary[tab].partial += 1;
      if (leave?.guess) summary[tab].guessed += 1;
    }
  }
  return { requests, summary };
}
