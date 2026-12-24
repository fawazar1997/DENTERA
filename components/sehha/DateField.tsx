"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { gregorianOfHijri, hijriOf, isDay } from "@/lib/sehhaShared";
import type { SehhaText } from "@/lib/sehhaText";

export type Cal = "g" | "h";
export type DateValue = { date: string; cal: Cal };

const parts = (day: string) => day.split(/[-/]/).map(Number) as [number, number, number];
const join = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const show = (day: string) => {
  const [y, m, d] = parts(day);
  return `${d}/${m}/${y}`;
};

/** A date in the other calendar ("" when there is none). */
export function convertDate(v: DateValue, to: Cal): string {
  if (!v.date || v.cal === to) return v.date;
  if (to === "h") return hijriOf(v.date).replace(/\//g, "-");
  return gregorianOfHijri(...parts(v.date)) ?? "";
}

/**
 * A date picked from the Gregorian calendar. With `hijri` (the birth and leave dates), buttons
 * switch to a Hijri day, month and year: switching only changes how the date is shown, and it's
 * given back in the calendar it was picked in.
 */
export function DateField({
  label,
  value,
  onChange,
  t,
  hijri: both = false,
  required = false,
  min,
  max,
  written,
  shown,
  onShown,
  years = [110, 0],
}: {
  label: string;
  value: DateValue;
  onChange: (v: DateValue) => void;
  t: SehhaText;
  hijri?: boolean;
  required?: boolean;
  /** Gregorian days. */
  min?: string;
  max?: string;
  /** What the old file had, when it couldn't be read as a date. */
  written?: string;
  /** The calendar shown, when several fields switch together. */
  shown?: Cal;
  onShown?: (cal: Cal) => void;
  /** Hijri years offered: how many before this one, and after it. */
  years?: [number, number];
}) {
  const [own, setOwn] = useState<Cal>(both ? value.cal : "g");
  const cal = shown ?? own;
  const setCal = onShown ?? setOwn;
  const greg = useMemo(() => convertDate(value, "g"), [value]);
  const hijri = useMemo(() => convertDate(value, "h"), [value]);

  // The Hijri lists, possibly half chosen.
  const [draft, setDraft] = useState<[string, string, string]>(["", "", ""]);
  useEffect(() => {
    if (hijri) setDraft(parts(hijri).map(String) as [string, string, string]);
  }, [hijri]);
  const [y, m, d] = draft;
  const has30 = useMemo(() => !y || !m || Boolean(gregorianOfHijri(Number(y), Number(m), 30)), [y, m]);
  const thisYear = Number(hijriOf(new Date().toISOString().slice(0, 10)).slice(0, 4));
  const list = Array.from({ length: years[0] + years[1] + 1 }, (_, i) => thisYear + years[1] - i);
  if (y && !list.includes(Number(y))) list.push(Number(y));

  const pickHijri = (next: [string, string, string]) => {
    if (next[0] && next[1] && next[2] === "30" && !gregorianOfHijri(Number(next[0]), Number(next[1]), 30)) next[2] = "29";
    setDraft(next);
    if (next.some((x) => !x)) return onChange({ date: "", cal: "h" });
    const [yy, mm, dd] = next.map(Number);
    onChange({ date: gregorianOfHijri(yy, mm, dd) ? join(yy, mm, dd) : "", cal: "h" });
  };

  const other = !both ? "" : cal === "g" ? hijri : greg;
  const wrong = Boolean(greg && ((min && greg < min) || (max && greg > max)));
  const select = "input min-w-0 !px-2 text-center";
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        {both && (
          <span className="mb-1 inline-flex rounded-full bg-ink-50 p-0.5">
            {(["g", "h"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cal === c}
                onClick={() => setCal(c)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${cal === c ? "bg-ink-950 text-white" : "text-ink-600 hover:text-ink-900"}`}
              >
                {c === "g" ? t.gregorian : t.hijriCal}
              </button>
            ))}
          </span>
        )}
      </div>
      {cal === "g" ? (
        <div className="relative">
          <input
            type="date"
            aria-label={label}
            value={greg}
            min={min}
            max={max}
            required={required}
            onChange={(e) => {
              if (!e.target.value) setDraft(["", "", ""]);
              onChange({ date: isDay(e.target.value) ? e.target.value : "", cal: "g" });
            }}
            onClick={(e) => {
              // The whole field opens the calendar, not only its small icon.
              try {
                e.currentTarget.showPicker();
              } catch {
                // Not supported here: the icon and typing still work.
              }
            }}
            className="input"
          />
          <span className="date-hint pointer-events-none absolute inset-y-0 end-3 items-center text-ink-500">
            <CalendarDays className="h-4 w-4" />
          </span>
          {!greg && <span className="date-hint pointer-events-none absolute inset-y-0 start-4 items-center text-sm text-ink-400">{t.pickDate}</span>}
        </div>
      ) : (
        <div className="grid grid-cols-[4rem_minmax(0,1fr)_5rem] gap-1.5">
          <select aria-label={`${label}: ${t.dayName}`} value={d} required={required} onChange={(e) => pickHijri([y, m, e.target.value])} className={select}>
            <option value="">{t.dayName}</option>
            {Array.from({ length: has30 ? 30 : 29 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
          <select aria-label={`${label}: ${t.monthName}`} value={m} required={required} onChange={(e) => pickHijri([y, e.target.value, d])} className={select}>
            <option value="">{t.monthName}</option>
            {t.hijriMonths.map((name, i) => (
              <option key={name} value={i + 1}>
                {i + 1} - {name}
              </option>
            ))}
          </select>
          <select aria-label={`${label}: ${t.yearName}`} value={y} required={required} onChange={(e) => pickHijri([e.target.value, m, d])} className={select}>
            <option value="">{t.yearName}</option>
            {list.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      )}
      <span className={`mt-1 block text-[11px] ${wrong ? "font-bold text-accent-800" : "text-ink-400"}`}>
        {wrong ? t.dateRange : other ? `${t.equals} ${show(other)} ${cal === "g" ? t.hijri : t.greg}` : written ? `${t.written}: ${written}` : ""}
      </span>
    </div>
  );
}
