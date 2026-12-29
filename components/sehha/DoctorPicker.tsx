"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { foldArabic } from "@/lib/arabicSearch";
import type { SehhaText } from "@/lib/sehhaText";

/** A name for searching: folded, without the title (د. / أ.د. / Dr. / Prof.). */
export const bareName = (name: string) =>
  foldArabic(name)
    .replace(/^(?:(?:ا\s*\.\s*د|د|dr|prof)\s*[./]\s*|(?:دكتوره?|dr|prof)\s+)+/i, "")
    .trim();

/** Whether a typed name (bare) finds a doctor: every word, spaces aside («عبد العزيز» = «عبدالعزيز»). */
export function matchesDoctor(doctor: string, q: string): boolean {
  const name = bareName(doctor);
  const joined = name.replace(/\s/g, "");
  return q.split(" ").every((word) => name.includes(word)) || joined.includes(q.replace(/\s/g, ""));
}

/**
 * The treating doctor, from the clinic's list: opens on tap, narrows as one types. A name that
 * isn't on the list is only taken when chosen as such, so a half-typed one is never saved.
 */
export function DoctorPicker({ value, onChange, doctors, t }: { value: string; onChange: (name: string) => void; doctors: string[]; t: SehhaText }) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);

  const q = bareName(query);
  const found = doctors.filter((d) => matchesDoctor(d, q));
  const typed = query.replace(/\s+/g, " ").trim();
  const options = [
    ...found.map((name) => ({ name, extra: false })),
    ...(typed.length >= 2 && !doctors.some((d) => bareName(d).replace(/\s/g, "") === q.replace(/\s/g, "")) ? [{ name: typed, extra: true }] : []),
  ];

  useEffect(() => {
    if (open) list.current?.children[at]?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  const show = () => {
    if (open) return;
    setQuery("");
    setAt(Math.max(0, doctors.indexOf(value)));
    setOpen(true);
  };
  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-label={t.col.doctor}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && options[at] ? `${id}-${at}` : undefined}
        autoComplete="off"
        required
        maxLength={60}
        value={open ? query : value}
        placeholder={open && value ? value : t.doctorPh}
        onFocus={show}
        onClick={show}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return show();
            setAt((n) => Math.min(options.length - 1, Math.max(0, n + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (open && e.key === "Enter") {
            e.preventDefault();
            if (options[at]) pick(options[at].name);
          } else if (open && e.key === "Escape") {
            // Closes the list, not the form around it.
            e.stopPropagation();
            setOpen(false);
          }
        }}
        className="input !pe-10"
      />
      <ChevronDown className={`pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500 transition ${open ? "rotate-180" : ""}`} />
      {open && (
        <ul
          id={`${id}-list`}
          ref={list}
          role="listbox"
          aria-label={t.col.doctor}
          // Keeps the field focused while the list is tapped or scrolled.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-ink-100 bg-white p-1 shadow-xl"
        >
          {options.length === 0 && <li className="px-3 py-2 text-sm text-ink-500">{t.noDoctor}</li>}
          {options.map((o, i) => (
            <li
              key={`${o.extra}-${o.name}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.name === value}
              onClick={() => pick(o.name)}
              onMouseMove={() => i !== at && setAt(i)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-ink-900 ${i === at ? "bg-primary-50" : ""} ${o.extra ? "border-t border-ink-50" : ""}`}
            >
              {o.extra && <Plus className="h-4 w-4 shrink-0 text-primary-700" />}
              <span className="min-w-0 flex-1">{o.extra ? `${t.otherDoctor}: ${o.name}` : o.name}</span>
              {o.name === value && <Check className="h-4 w-4 shrink-0 text-primary-700" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
