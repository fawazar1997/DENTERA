"use client";

import { useMemo, useState } from "react";
import { CalendarCheck, Clock, Inbox, Percent, PhoneCall, RotateCcw, TrendingDown, TrendingUp } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { BookingStatus } from "@/lib/types";
import { addDays, inRange, periodRange, riyadhDay, type Period } from "@/lib/bookingPeriod";
import type { BookingStatsText } from "@/lib/bookingStatsText";
import { STATUS_ORDER, STATUS_STYLE, type BoardBooking, type BoardLabels } from "./BookingsBoard";
import { PrintButton } from "./coordinators/PrintButton";

type Option = { id: string; name: string };
type Props = {
  bookings: BoardBooking[];
  departments: Option[];
  branches: Option[];
  extensions: string[];
  locale: Locale;
  labels: BoardLabels;
  t: BookingStatsText;
};

const OPEN: BookingStatus[] = ["new", "no_answer", "callback"];
const HOUR = 3_600_000;

/** Minutes from the request to its first status update (null: not handled yet). */
function firstResponse(b: BoardBooking): number | null {
  const created = new Date(b.createdAt).getTime();
  const first = b.history.map((h) => new Date(h.at).getTime()).filter((at) => at >= created).sort((x, y) => x - y)[0];
  return first === undefined ? null : (first - created) / 60_000;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

/** Figures of a set of requests. */
function summarize(list: BoardBooking[]) {
  const by = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<BookingStatus, number>;
  const responses: number[] = [];
  for (const b of list) {
    by[b.status] += 1;
    const r = firstResponse(b);
    if (r !== null) responses.push(r);
  }
  const total = list.length;
  return {
    total,
    by,
    booked: by.booked,
    rate: pct(by.booked, total),
    handled: total - by.new,
    handledRate: pct(total - by.new, total),
    open: OPEN.reduce((s, k) => s + by[k], 0),
    response: avg(responses),
    within1h: pct(responses.filter((m) => m <= 60).length, total),
  };
}

export function BookingsStats({ bookings, departments, branches, extensions, locale, labels, t }: Props) {
  const [period, setPeriod] = useState<Period>("month");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [department, setDepartment] = useState("");
  const [branch, setBranch] = useState("");
  const [extension, setExtension] = useState("");
  const [source, setSource] = useState("");

  const sources = useMemo(() => [...new Set(bookings.map((b) => b.source).filter((s): s is string => !!s))].sort(), [bookings]);
  const range = useMemo(() => periodRange(period, dateFrom, dateTo), [period, dateFrom, dateTo]);

  // Every filter but the dates, so the previous period can be compared.
  const matches = (b: BoardBooking) =>
    (!department || b.departmentId === department) &&
    (!branch || b.branchId === branch) &&
    (!extension || (extension === "-" ? !b.extension : b.extension === extension)) &&
    (!source || b.source === source);

  const list = useMemo(() => bookings.filter((b) => matches(b) && inRange(b.createdAt, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, range, department, branch, extension, source]);

  // The same length of time just before the chosen range (when it has both ends).
  const prev = useMemo(() => {
    if (!range.from || !range.to) return null;
    const days = Math.round((new Date(range.to).getTime() - new Date(range.from).getTime()) / 86_400_000) + 1;
    const pr = { from: addDays(range.from, -days), to: addDays(range.from, -1) };
    return summarize(bookings.filter((b) => matches(b) && inRange(b.createdAt, pr)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, range, department, branch, extension, source]);

  const s = useMemo(() => summarize(list), [list]);
  const nf = new Intl.NumberFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { maximumFractionDigits: 1 });
  const fmtDuration = (m: number | null) => {
    if (m === null) return t.noData;
    if (m < 1) return t.lessMinute;
    if (m < 60) return `${Math.round(m)} ${t.minutes}`;
    if (m < 48 * 60) return `${nf.format(Math.round((m / 60) * 10) / 10)} ${t.hours}`;
    return `${nf.format(Math.round((m / 1440) * 10) / 10)} ${t.days}`;
  };
  const fmtPct = (v: number | null) => (v === null ? t.noData : `${nf.format(v)}%`);

  const reset = () => {
    setPeriod("month");
    setDateFrom("");
    setDateTo("");
    setDepartment("");
    setBranch("");
    setExtension("");
    setSource("");
  };

  // On paper: what was printed (title, period, filters, when).
  const tag = locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB";
  const dayText = (d: string) => new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const periodNames: Record<Period, string> = {
    "": labels.periodAll,
    today: labels.periodToday,
    yesterday: labels.periodYesterday,
    week: labels.periodWeek,
    month: labels.periodMonth,
    lastMonth: labels.periodLastMonth,
    custom: labels.periodCustom,
  };
  const periodText =
    range.from || range.to
      ? `${periodNames[period]}: ${range.from ? dayText(range.from) : "…"} – ${range.to ? dayText(range.to) : "…"}`
      : periodNames[period];
  const filterText = [
    department && departments.find((d) => d.id === department)?.name,
    branch && branches.find((b) => b.id === branch)?.name,
    extension && (extension === "-" ? t.unassigned : `${labels.extensionShort} ${extension}`),
    source,
  ].filter(Boolean).join(" · ");

  return (
    <div id="bookings-stats" className="space-y-5">
      <div className="hidden border-b border-ink-100 pb-3 print:block">
        <p className="text-lg font-extrabold text-ink-950">{t.title}</p>
        <p className="mt-1 text-sm text-ink-700">
          <b>{t.period}:</b> {periodText}
          {filterText && (
            <>
              {" · "}
              <b>{t.filters}:</b> {filterText}
            </>
          )}
        </p>
        <p className="text-xs text-ink-500">
          {t.printedAt} {new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date())}
        </p>
      </div>
      {/* Filters */}
      <div className="card p-4 sm:p-5 print:hidden">
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label={labels.periodAll} className="input">
            <option value="">{labels.periodAll}</option>
            <option value="today">{labels.periodToday}</option>
            <option value="yesterday">{labels.periodYesterday}</option>
            <option value="week">{labels.periodWeek}</option>
            <option value="month">{labels.periodMonth}</option>
            <option value="lastMonth">{labels.periodLastMonth}</option>
            <option value="custom">{labels.periodCustom}</option>
          </select>
          {period === "custom" && (
            <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1">
              <label className="text-xs font-semibold text-ink-500">
                {labels.dateFrom}
                <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} className="input mt-1" />
              </label>
              <label className="text-xs font-semibold text-ink-500">
                {labels.dateTo}
                <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} className="input mt-1" />
              </label>
            </div>
          )}
          <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label={labels.department} className="input">
            <option value="">{labels.allDepartments}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label={labels.allBranches} className="input">
            <option value="">{labels.allBranches}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select value={extension} onChange={(e) => setExtension(e.target.value)} aria-label={labels.colExtension} className="input">
            <option value="">{labels.allExtensions}</option>
            <option value="-">{t.unassigned}</option>
            {extensions.map((x) => (
              <option key={x} value={x}>
                {labels.extensionShort} {x}
              </option>
            ))}
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value)} aria-label={t.bySource} className="input col-span-2 sm:col-span-1">
            <option value="">{t.allSources}</option>
            {sources.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline">
            <RotateCcw className="h-4 w-4" />
            {t.reset}
          </button>
          <PrintButton target="bookings-stats" label={t.print} />
        </div>
      </div>

      {/* Headline figures */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6 print:grid-cols-3">
        <Kpi icon={Inbox} label={t.total} value={nf.format(s.total)} change={prev ? change(s.total, prev.total) : null} t={t} />
        <Kpi icon={CalendarCheck} label={t.booked} value={nf.format(s.booked)} sub={`${fmtPct(s.rate)} ${t.ofTotal}`} change={prev ? change(s.booked, prev.booked) : null} t={t} />
        <Kpi icon={Percent} label={t.conversion} value={fmtPct(s.rate)} change={prev && s.rate !== null && prev.rate !== null ? { delta: Math.round((s.rate - prev.rate) * 10) / 10, points: true } : null} t={t} />
        <Kpi icon={PhoneCall} label={t.handled} value={nf.format(s.handled)} sub={`${fmtPct(s.handledRate)} ${t.ofTotal}`} t={t} />
        <Kpi icon={Clock} label={t.response} value={fmtDuration(s.response)} sub={s.within1h === null ? undefined : `${fmtPct(s.within1h)} ${t.within1h}`} hint={t.responseHint} t={t} />
        <Kpi icon={RotateCcw} label={t.open} value={nf.format(s.open)} sub={t.openHint} t={t} />
      </div>

      {s.total === 0 ? (
        <p className="card py-14 text-center text-ink-500">{t.none}</p>
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] print:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <TimeChart list={list} range={range} t={t} labels={labels} nf={nf} locale={locale} />
            <StatusBars s={s} labels={labels} t={t} nf={nf} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2 print:grid-cols-2">
            <HourChart list={list} t={t} nf={nf} />
            <WeekdayChart list={list} t={t} nf={nf} />
          </div>
          <div className="grid gap-5 xl:grid-cols-2 print:grid-cols-1">
            <GroupTable
              title={t.byExtension}
              rows={group(list, (b) => (b.extension ? `${labels.extensionShort} ${b.extension}` : t.unassigned))}
              t={t}
              nf={nf}
              fmtPct={fmtPct}
              fmtDuration={fmtDuration}
            />
            <AgentTable list={list} t={t} nf={nf} />
            <GroupTable title={t.byDepartment} rows={group(list, (b) => b.department)} t={t} nf={nf} fmtPct={fmtPct} fmtDuration={fmtDuration} />
            <GroupTable title={t.byBranch} rows={group(list, (b) => b.branch ?? t.anyBranch)} t={t} nf={nf} fmtPct={fmtPct} fmtDuration={fmtDuration} />
            <GroupTable title={t.byDoctor} rows={group(list, (b) => b.doctor ?? t.noDoctor)} t={t} nf={nf} fmtPct={fmtPct} fmtDuration={fmtDuration} limit={15} />
            <GroupTable title={t.bySource} rows={group(list, (b) => b.source ?? t.unknownSource)} t={t} nf={nf} fmtPct={fmtPct} fmtDuration={fmtDuration} />
          </div>
        </>
      )}
    </div>
  );
}

function change(now: number, before: number): { delta: number; points?: boolean } | null {
  if (!before) return null;
  return { delta: Math.round(((now - before) / before) * 1000) / 10 };
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  hint,
  change,
  t,
}: {
  icon: typeof Inbox;
  label: string;
  value: string;
  sub?: string;
  hint?: string;
  change?: { delta: number; points?: boolean } | null;
  t: BookingStatsText;
}) {
  return (
    <div className="card break-inside-avoid p-4" title={hint}>
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-500">
        <Icon className="h-4 w-4 text-primary-600" />
        {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink-950">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
      {change && change.delta !== 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
          <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-bold ${change.delta > 0 ? "bg-primary-50 text-primary-800" : "bg-accent-100 text-ink-800"}`}>
            {change.delta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            <span dir="ltr">
              {change.delta > 0 ? "+" : ""}
              {change.delta}
              {change.points ? "" : "%"}
            </span>
            {change.points && <span>{t.points}</span>}
          </span>
          <span className="whitespace-nowrap font-semibold text-ink-400">{t.vsPrev}</span>
        </p>
      )}
    </div>
  );
}

type Row = { name: string; total: number; booked: number; noAnswer: number; open: number; response: number | null };

function group(list: BoardBooking[], key: (b: BoardBooking) => string): Row[] {
  const m = new Map<string, BoardBooking[]>();
  for (const b of list) {
    const k = key(b);
    m.set(k, [...(m.get(k) ?? []), b]);
  }
  return [...m.entries()]
    .map(([name, items]) => {
      const responses = items.map(firstResponse).filter((r): r is number => r !== null);
      return {
        name,
        total: items.length,
        booked: items.filter((b) => b.status === "booked").length,
        noAnswer: items.filter((b) => b.status === "no_answer").length,
        open: items.filter((b) => OPEN.includes(b.status)).length,
        response: avg(responses),
      };
    })
    .sort((a, b) => b.total - a.total);
}

function GroupTable({
  title,
  rows,
  t,
  nf,
  fmtPct,
  fmtDuration,
  limit,
}: {
  title: string;
  rows: Row[];
  t: BookingStatsText;
  nf: Intl.NumberFormat;
  fmtPct: (v: number | null) => string;
  fmtDuration: (m: number | null) => string;
  limit?: number;
}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...shown.map((r) => r.total));
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <h2 className="font-bold text-ink-900">{title}</h2>
      {/* Phones: one compact card per row instead of a table that scrolls sideways. */}
      <ul className="mt-2 divide-y divide-ink-50 sm:hidden print:hidden">
        {shown.map((r) => (
          <li key={r.name} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold text-ink-900">{r.name}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-ink-950">{nf.format(r.total)}</span>
            </div>
            <span className="mt-1 block h-1 rounded-full bg-ink-50">
              <span className="block h-1 rounded-full bg-primary-500" style={{ width: `${(r.total / max) * 100}%` }} />
            </span>
            <MiniStats
              items={[
                [t.colBooked, nf.format(r.booked)],
                [t.colRate, fmtPct(pct(r.booked, r.total))],
                [t.colNoAnswer, nf.format(r.noAnswer)],
                [t.colOpen, nf.format(r.open)],
                [t.colResponse, fmtDuration(r.response)],
              ]}
            />
          </li>
        ))}
      </ul>
      <div className="mt-3 hidden overflow-x-auto sm:block print:block">
        <table className="w-full min-w-[30rem] text-sm">
          <thead className="text-xs text-ink-500">
            <tr>
              {[t.colName, t.colTotal, t.colBooked, t.colRate, t.colNoAnswer, t.colOpen, t.colResponse].map((h, i) => (
                <th key={i} className={`py-2 font-semibold ${i === 0 ? "text-start" : "text-center"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-50">
            {shown.map((r) => (
              <tr key={r.name}>
                <td className="py-2 pe-2">
                  <span className="block max-w-[14rem] truncate font-semibold text-ink-900">{r.name}</span>
                  {/* The share of requests, as a thin bar under the name. */}
                  <span className="mt-1 block h-1 rounded-full bg-ink-50">
                    <span className="block h-1 rounded-full bg-primary-500" style={{ width: `${(r.total / max) * 100}%` }} />
                  </span>
                </td>
                <td className="py-2 text-center font-bold tabular-nums text-ink-950">{nf.format(r.total)}</td>
                <td className="py-2 text-center tabular-nums">{nf.format(r.booked)}</td>
                <td className="py-2 text-center tabular-nums">{fmtPct(pct(r.booked, r.total))}</td>
                <td className="py-2 text-center tabular-nums">{nf.format(r.noAnswer)}</td>
                <td className="py-2 text-center tabular-nums">{nf.format(r.open)}</td>
                <td className="whitespace-nowrap py-2 text-center tabular-nums text-ink-600">{fmtDuration(r.response)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Staff (the name typed on the requests page), from the status-update history. */
function AgentTable({ list, t, nf }: { list: BoardBooking[]; t: BookingStatsText; nf: Intl.NumberFormat }) {
  const rows = useMemo(() => {
    const m = new Map<string, { updates: number; requests: Set<string>; booked: Set<string> }>();
    for (const b of list)
      for (const h of b.history) {
        const name = h.agent?.trim() || t.noAgent;
        const r = m.get(name) ?? { updates: 0, requests: new Set(), booked: new Set() };
        r.updates += 1;
        r.requests.add(b.id);
        if (h.status === "booked") r.booked.add(b.id);
        m.set(name, r);
      }
    return [...m.entries()].map(([name, r]) => ({ name, updates: r.updates, requests: r.requests.size, booked: r.booked.size })).sort((a, b) => b.requests - a.requests);
  }, [list, t.noAgent]);
  const max = Math.max(1, ...rows.map((r) => r.requests));
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <h2 className="font-bold text-ink-900">{t.byAgent}</h2>
      <p className="text-xs text-ink-500">{t.byAgentHint}</p>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-500">{t.noData}</p>
      ) : (
        <>
        <ul className="mt-2 divide-y divide-ink-50 sm:hidden print:hidden">
          {rows.map((r) => (
            <li key={r.name} className="py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold text-ink-900">{r.name}</span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-ink-950">{nf.format(r.requests)}</span>
              </div>
              <span className="mt-1 block h-1 rounded-full bg-ink-50">
                <span className="block h-1 rounded-full bg-primary-500" style={{ width: `${(r.requests / max) * 100}%` }} />
              </span>
              <MiniStats
                items={[
                  [t.colBooked, nf.format(r.booked)],
                  [t.colUpdates, nf.format(r.updates)],
                ]}
              />
            </li>
          ))}
        </ul>
        <div className="mt-3 hidden overflow-x-auto sm:block print:block">
          <table className="w-full min-w-[24rem] text-sm">
            <thead className="text-xs text-ink-500">
              <tr>
                {[t.colName, t.colRequests, t.colBooked, t.colUpdates].map((h, i) => (
                  <th key={i} className={`py-2 font-semibold ${i === 0 ? "text-start" : "text-center"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {rows.map((r) => (
                <tr key={r.name}>
                  <td className="py-2 pe-2">
                    <span className="block max-w-[14rem] truncate font-semibold text-ink-900">{r.name}</span>
                    <span className="mt-1 block h-1 rounded-full bg-ink-50">
                      <span className="block h-1 rounded-full bg-primary-500" style={{ width: `${(r.requests / max) * 100}%` }} />
                    </span>
                  </td>
                  <td className="py-2 text-center font-bold tabular-nums text-ink-950">{nf.format(r.requests)}</td>
                  <td className="py-2 text-center tabular-nums">{nf.format(r.booked)}</td>
                  <td className="py-2 text-center tabular-nums">{nf.format(r.updates)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}

/** A row's other figures as "label value" pairs (the phone layout of the tables). */
function MiniStats({ items }: { items: [string, string][] }) {
  return (
    <dl className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-500">
      {items.map(([k, v]) => (
        <div key={k} className="flex gap-1">
          <dt>{k}</dt>
          <dd className="font-semibold tabular-nums text-ink-800">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Status breakdown: one bar per status, with count and share. */
function StatusBars({ s, labels, t, nf }: { s: ReturnType<typeof summarize>; labels: BoardLabels; t: BookingStatsText; nf: Intl.NumberFormat }) {
  const max = Math.max(1, ...STATUS_ORDER.map((k) => s.by[k]));
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <h2 className="font-bold text-ink-900">{t.byStatus}</h2>
      <ul className="mt-4 space-y-3">
        {STATUS_ORDER.map((k) => (
          <li key={k} title={`${labels.statuses[k]}: ${s.by[k]}`}>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2 font-semibold text-ink-800">
                <span className={`h-2.5 w-2.5 rounded-full ${STATUS_STYLE[k].dot}`} />
                {labels.statuses[k]}
              </span>
              <span className="tabular-nums text-ink-600">
                <b className="text-ink-950">{nf.format(s.by[k])}</b> · {s.total ? `${nf.format(Math.round((s.by[k] / s.total) * 1000) / 10)}%` : "—"}
              </span>
            </div>
            <span className="mt-1.5 block h-2 rounded-full bg-ink-50">
              <span className={`block h-2 rounded-full ${STATUS_STYLE[k].dot}`} style={{ width: `${(s.by[k] / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Columns over time (by day, or by week / month for long ranges): booked on the bottom, the rest above. */
function TimeChart({
  list,
  range,
  t,
  labels,
  nf,
  locale,
}: {
  list: BoardBooking[];
  range: { from: string | null; to: string | null };
  t: BookingStatsText;
  labels: BoardLabels;
  nf: Intl.NumberFormat;
  locale: Locale;
}) {
  const days = list.map((b) => riyadhDay(b.createdAt)).sort();
  const from = range.from ?? days[0];
  const to = range.to ?? days[days.length - 1];
  const span = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1;
  const unit: "day" | "week" | "month" = span <= 62 ? "day" : span <= 26 * 7 ? "week" : "month";
  const bucketOf = (day: string) => {
    if (unit === "day") return day;
    if (unit === "month") return day.slice(0, 7);
    // Weeks start on Sunday (as the clinic's week does).
    const d = new Date(`${day}T12:00:00Z`);
    return addDays(day, -d.getUTCDay());
  };
  const buckets: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const k = bucketOf(d);
    if (buckets[buckets.length - 1] !== k) buckets.push(k);
  }
  const data = new Map(buckets.map((k) => [k, { total: 0, booked: 0 }]));
  for (const b of list) {
    const v = data.get(bucketOf(riyadhDay(b.createdAt)));
    if (!v) continue;
    v.total += 1;
    if (b.status === "booked") v.booked += 1;
  }
  const max = Math.max(1, ...[...data.values()].map((v) => v.total));
  const tag = locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB";
  const label = (k: string) =>
    unit === "month"
      ? new Intl.DateTimeFormat(tag, { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${k}-15T12:00:00Z`))
      : new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${k}T12:00:00Z`));
  const every = Math.max(1, Math.ceil(buckets.length / 10));
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-ink-900">{unit === "day" ? t.daily : unit === "week" ? t.weekly : t.monthly}</h2>
        <span className="flex items-center gap-3 text-xs text-ink-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-ink-900" />
            {labels.statuses.booked}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-primary-300" />
            {t.others}
          </span>
        </span>
      </div>
      <div className="mt-4 flex h-48 items-end gap-[2px]" dir="ltr">
        {buckets.map((k) => {
          const v = data.get(k)!;
          return (
            <div key={k} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${label(k)} — ${nf.format(v.total)} (${labels.statuses.booked}: ${nf.format(v.booked)})`}>
              {v.total > v.booked && <span className="block rounded-t-[3px] bg-primary-300 group-hover:bg-primary-400" style={{ height: `${((v.total - v.booked) / max) * 100}%` }} />}
              {v.booked > 0 && <span className={`block bg-ink-900 ${v.total === v.booked ? "rounded-t-[3px]" : ""}`} style={{ height: `${(v.booked / max) * 100}%` }} />}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-[2px] text-[10px] text-ink-400" dir="ltr">
        {buckets.map((k, i) => (
          <span key={k} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">
            {i % (every * 2) === 0 ? label(k) : i % every === 0 ? <span className="hidden sm:inline">{label(k)}</span> : ""}
          </span>
        ))}
      </div>
    </section>
  );
}

/** Requests by hour of arrival (Riyadh). */
function HourChart({ list, t, nf }: { list: BoardBooking[]; t: BookingStatsText; nf: Intl.NumberFormat }) {
  const hours = new Array(24).fill(0) as number[];
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "numeric", hourCycle: "h23" });
  for (const b of list) hours[Number(fmt.format(new Date(b.createdAt))) % 24] += 1;
  const max = Math.max(1, ...hours);
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <h2 className="font-bold text-ink-900">{t.byHour}</h2>
      <p className="text-xs text-ink-500">{t.byHourHint}</p>
      <div className="mt-4 flex h-36 items-end gap-[3px]" dir="ltr">
        {hours.map((n, h) => (
          <span key={h} className="block min-w-0 flex-1 rounded-t-[3px] bg-primary-500 hover:bg-primary-600" style={{ height: `${(n / max) * 100}%`, minHeight: n ? 2 : 0 }} title={`${String(h).padStart(2, "0")}:00 — ${nf.format(n)}`} />
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[10px] text-ink-400" dir="ltr">
        {hours.map((_, h) => (
          <span key={h} className="min-w-0 flex-1 text-center">
            {h % 3 === 0 ? h : ""}
          </span>
        ))}
      </div>
    </section>
  );
}

/** Requests by day of the week, with the booked share. */
function WeekdayChart({ list, t, nf }: { list: BoardBooking[]; t: BookingStatsText; nf: Intl.NumberFormat }) {
  const rows = t.weekdays.map((name) => ({ name, total: 0, booked: 0 }));
  for (const b of list) {
    const d = new Date(`${riyadhDay(b.createdAt)}T12:00:00Z`).getUTCDay();
    rows[d].total += 1;
    if (b.status === "booked") rows[d].booked += 1;
  }
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="card min-w-0 break-inside-avoid p-4 sm:p-5">
      <h2 className="font-bold text-ink-900">{t.byWeekday}</h2>
      <ul className="mt-4 space-y-2.5">
        {rows.map((r) => (
          <li key={r.name} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-sm" title={`${r.name}: ${r.total}`}>
            <span className="font-semibold text-ink-700">{r.name}</span>
            <span className="flex h-2.5 overflow-hidden rounded-full bg-ink-50">
              <span className="block h-full bg-ink-900" style={{ width: `${(r.booked / max) * 100}%` }} />
              <span className="block h-full bg-primary-300" style={{ width: `${((r.total - r.booked) / max) * 100}%` }} />
            </span>
            <span className="text-end font-bold tabular-nums text-ink-950">{nf.format(r.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
