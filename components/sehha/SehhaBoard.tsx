"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, UserPlus, X } from "lucide-react";
import {
  SEHHA_EDITABLE,
  SEHHA_KINDS,
  SEHHA_RELATIONS,
  SEHHA_STATUSES,
  SEHHA_TABS,
  BRANCH_TABS,
  STAFF_DAYS,
  hijriOf,
  lastChange,
  personName,
  type SehhaBranch,
  type SehhaRequest,
  type SehhaStatus,
  type SehhaTab,
} from "@/lib/sehhaShared";
import { deleteSehhaRequestAction, saveSehhaRequestAction, setSehhaIdAction, setSehhaStatusAction } from "@/lib/sehhaActions";
import { periodRange, riyadhDay, PERIODS, type Period } from "@/lib/bookingPeriod";
import type { SehhaText } from "@/lib/sehhaText";
import { DoctorPicker, bareName } from "./DoctorPicker";
import { convertDate, DateField, type DateValue } from "./DateField";
import { CopyButton } from "./CopyButton";
import { pasteDay, requestText } from "./copyText";

type Role = "staff" | "supervisor" | "admin";

/** Where the employee's name used to be remembered: the clinic's devices are shared, so it is only cleared now. */
const OLD_NAME_KEY = "dentera-sehha-name";
const PAGE = 200;
const TAB_KEY = "dentera-sehha-tab";

export const STATUS_STYLE: Record<SehhaStatus, string> = {
  new: "bg-primary-500 text-white",
  doctor: "bg-amber-100 text-amber-900",
  fix: "bg-accent-100 text-accent-800",
  uploaded: "bg-primary-100 text-primary-800",
  issued: "bg-emerald-600 text-white",
  rejected: "bg-ink-100 text-ink-600",
  archived: "bg-white text-ink-500 ring-1 ring-ink-200",
};

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  remove(k: string) {
    try {
      localStorage.removeItem(k);
    } catch {
      // Nothing kept there.
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      // Not remembered; still used now.
    }
  },
};

/** 2026-12-05 → 5/12/2026 */
const dmy = (day: string) => {
  if (!day) return "";
  const [y, m, d] = day.split("-");
  return `${Number(d)}/${Number(m)}/${y}`;
};
const when = (at: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(at));
const span = (a: string, b?: string) => (b ? Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1 : 1);

export function SehhaBoard({
  branch,
  requests,
  role,
  linkKey,
  doctors,
  exportHref,
  archived,
  oldShown = archived?.shown ?? false,
  t,
}: {
  /** The branch whose record this is; `requests` are its own only. */
  branch: SehhaBranch;
  requests: SehhaRequest[];
  /** The old spreadsheet's records: how many, whether they're shown, and the link that switches. */
  oldShown?: boolean;
  archived?: { count: number; shown: boolean; href: string };
  role: Role;
  /** The private link's key (none in the control panel). */
  linkKey?: string;
  /** The clinic's doctors' names, to pick from. */
  doctors: string[];
  exportHref?: string;
  t: SehhaText;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const manage = role !== "staff";
  const tabs = BRANCH_TABS[branch];
  const [tab, setTab] = useState<SehhaTab | "all">(manage && tabs.length > 1 ? "all" : tabs[0]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SehhaStatus | "">("");
  const [kind, setKind] = useState("");
  const [period, setPeriod] = useState<Period>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  // Only those whose ID number couldn't be read.
  const [badId, setBadId] = useState(false);
  const [form, setForm] = useState<{ request?: SehhaRequest } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [flash, setFlash] = useState("");
  // A status chosen in the table, waiting for the name of who changes it.
  const [change, setChange] = useState<{ r: SehhaRequest; status: SehhaStatus } | null>(null);
  // Thousands of old records: drawn a page at a time.
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [tab, query, status, kind, period, dateFrom, dateTo, badId]);

  useEffect(() => store.remove(OLD_NAME_KEY), []);
  // The staff's floor is remembered on the device.
  useEffect(() => {
    const saved = store.get(TAB_KEY) as SehhaTab;
    if (!manage && BRANCH_TABS[branch].includes(saved)) setTab(saved);
  }, [manage, branch]);
  const pickTab = (v: SehhaTab | "all") => {
    setTab(v);
    if (v !== "all") store.set(TAB_KEY, v);
  };

  const filtered = useMemo(() => {
    const range = periodRange(period, dateFrom, dateTo);
    const q = query.trim().toLowerCase();
    return requests
      .filter((r) => (!range.from || r.entryDate >= range.from) && (!range.to || r.entryDate <= range.to))
      .filter((r) => !kind || r.kind === kind)
      .filter(
        (r) =>
          !q ||
          r.patientName.toLowerCase().includes(q) ||
          r.nationalId.toLowerCase().includes(q) ||
          (r.companion?.name ?? "").toLowerCase().includes(q) ||
          (r.companion?.nationalId ?? "").includes(q) ||
          (r.raw?.nationalId ?? "").toLowerCase().includes(q) ||
          (r.fileNo ?? "").includes(q) ||
          r.doctor.toLowerCase().includes(q)
      );
  }, [requests, period, dateFrom, dateTo, kind, query]);
  const tabCount = (v: SehhaTab | "all") => filtered.filter((r) => v === "all" || r.tab === v).length;
  const inTab = filtered.filter((r) => tab === "all" || r.tab === tab);
  const badIds = manage ? inTab.filter((r) => !r.nationalId).length : 0;
  const results = inTab
    .filter((r) => !badId || !r.nationalId)
    .filter((r) => !status || r.status === status)
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt));
  const statusCount = (s: SehhaStatus) => inTab.filter((r) => r.status === s).length;
  const shown = open ? requests.find((r) => r.id === open) : undefined;

  const saved = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(""), 2500);
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {/* The branch's floors, as tabs (none for a branch with a single sheet). */}
      <div className={tabs.length > 1 ? "" : "hidden"}>
        <div role="tablist" className={`grid gap-1 rounded-2xl border border-ink-100 bg-white p-1 shadow-sm sm:inline-flex ${manage ? "grid-cols-2" : "grid-cols-3"}`}>
          {(manage ? (["all", ...tabs] as const) : tabs).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={tab === v}
              onClick={() => pickTab(v)}
              className={`whitespace-nowrap rounded-xl px-2 py-2 text-sm font-bold transition sm:px-4 ${
                tab === v ? "bg-ink-950 text-white" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900"
              }`}
            >
              {v === "all" ? t.all : t.tabs[v]} <span className="text-xs opacity-70">({tabCount(v)})</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setForm({})} className="btn-primary">
            <Plus className="h-4 w-4" />
            {t.newRequest}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {exportHref && (
              <a href={exportHref} className="btn-outline py-2 text-sm" title={t.exportHint}>
                <Download className="h-4 w-4" />
                {t.export}
              </a>
            )}
            <button type="button" onClick={() => startRefresh(() => router.refresh())} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700">
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {t.refresh}
            </button>
          </div>
        </div>
        {!manage && <p className="mt-3 text-xs text-ink-500">{oldShown ? t.staffHintOld : t.staffHint}</p>}
        {oldShown && <p className="mt-3 text-xs text-ink-500">{t.approxHint}</p>}
        {archived && archived.count > 0 && (
          <a href={archived.href} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-3 py-1.5 text-xs font-bold text-ink-700 hover:bg-ink-100">
            {archived.shown ? t.hideArchived : `${t.showArchived} (${archived.count})`}
          </a>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {SEHHA_STATUSES.filter((s) => s !== "archived" || oldShown).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(status === s ? "" : s)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${status === s ? STATUS_STYLE[s] : "bg-ink-50 text-ink-700 hover:bg-ink-100"}`}
            >
              {t.statuses[s]} <span className="opacity-70">({statusCount(s)})</span>
            </button>
          ))}
          {(badIds > 0 || badId) && (
            <button
              type="button"
              aria-pressed={badId}
              onClick={() => setBadId(!badId)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${badId ? "bg-ink-950 text-white" : "bg-accent-50 text-accent-800 hover:bg-accent-100"}`}
            >
              {t.needId} <span className="opacity-70">({badIds})</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <div className="relative col-span-2">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} className="input !ps-10" />
          </div>
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t.col.kind} className="input">
            <option value="">{t.allKinds}</option>
            {SEHHA_KINDS.map((k) => (
              <option key={k} value={k}>
                {t.kinds[k]}
              </option>
            ))}
          </select>
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label={t.col.entryDate} className="input">
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {t.periods[p]}
              </option>
            ))}
          </select>
          {period === "custom" && (
            <div className="col-span-2 grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-ink-500">
                {t.dateFrom}
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input mt-1" />
              </label>
              <label className="text-xs font-semibold text-ink-500">
                {t.dateTo}
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input mt-1" />
              </label>
            </div>
          )}
        </div>
        <p className="mt-3 text-sm text-ink-500">
          <span className="font-bold text-ink-900">{results.length}</span> {t.results}
        </p>
      </div>

      {flash && (
        <p role="status" className="rounded-xl bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          {flash}
        </p>
      )}

      {results.length === 0 ? (
        <p className="card px-4 py-10 text-center text-ink-500">{t.empty}</p>
      ) : (
        <>
          {/* Wide screens: the essentials and the status; the rest opens with the row. */}
          <div className="card hidden overflow-x-auto lg:block">
            <table className="w-full text-start text-sm">
              <thead className="bg-ink-50 text-xs text-ink-600">
                <tr>
                  {[
                    ...(tab === "all" ? [t.col.tab] : []),
                    t.col.fileNo,
                    t.col.patientName,
                    t.col.nationalId,
                    t.col.doctor,
                    t.col.leave,
                    t.col.status,
                  ].map((h) => (
                    <th key={h} className="whitespace-nowrap px-2 py-2.5 xl:px-3 text-start font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {results.slice(0, limit).map((r) => (
                  <tr key={r.id} onClick={() => setOpen(r.id)} className="cursor-pointer hover:bg-primary-50/40">
                    {tab === "all" && <td className="whitespace-nowrap px-2 py-2.5 xl:px-3 text-xs text-ink-500">{t.tabs[r.tab]}</td>}
                    <td className="whitespace-nowrap px-2 py-2.5 xl:px-3 tabular-nums">{r.fileNo ?? "—"}</td>
                    <td className="px-2 py-2.5 xl:px-3 font-semibold text-ink-900">
                      <button type="button" className="text-start hover:text-primary-700 hover:underline">
                        {r.patientName}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 xl:px-3 tabular-nums">
                      <bdi>
                        <Id r={r} />
                      </bdi>
                    </td>
                    <td className="px-2 py-2.5 xl:px-3">{r.doctor}</td>
                    <td className="px-2 py-2.5 xl:px-3">
                      <Leave r={r} t={t} />
                      <span className="block text-[11px] text-ink-500">
                        {t.kinds[r.kind]}
                        {r.companion && ` · ${t.withCompanion}`}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 xl:px-3">
                      {viewOnly(r, role) ? (
                        <StatusBadge r={r} t={t} />
                      ) : (
                        <QuickStatus r={r} admin={role === "admin"} t={t} onPick={(status) => setChange({ r, status })} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones and tablets: one card per request. */}
          <ul className="card divide-y divide-ink-100 overflow-hidden lg:hidden">
            {results.slice(0, limit).map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpen(r.id)} className="block w-full px-4 py-3 text-start hover:bg-primary-50/40">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 font-bold text-ink-950">{r.patientName}</span>
                    <StatusBadge r={r} t={t} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {t.kinds[r.kind]}
                    {r.companion && ` ${t.withCompanion}`} · <Leave r={r} t={t} /> · {r.doctor}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {tab === "all" && `${t.tabs[r.tab]} · `}
                    <span dir="ltr">
                      <Id r={r} />
                    </span>
                    {r.fileNo && ` · ${t.col.fileNo} ${r.fileNo}`}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {results.length > limit && (
            <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="btn-outline mx-auto flex">
              {t.more} ({results.length - limit})
            </button>
          )}
        </>
      )}

      {form && (
        <RequestForm
          request={form.request}
          tab={tab === "all" ? tabs[0] : tab}
          tabs={role === "admin" ? SEHHA_TABS : tabs}
          linkKey={linkKey}
          doctors={doctors}
          t={t}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            saved(t.saved);
          }}
        />
      )}
      {change && (
        <StatusChange
          r={change.r}
          status={change.status}
          linkKey={linkKey}
          t={t}
          onClose={() => setChange(null)}
          onSaved={(by) => {
            setChange(null);
            saved(`${t.savedAs} ${by}`);
          }}
        />
      )}
      {shown && !form && (
        <Details
          r={shown}
          role={role}
          linkKey={linkKey}
          t={t}
          onClose={() => setOpen(null)}
          onEdit={() => setForm({ request: shown })}
          onChanged={(closeIt) => {
            if (closeIt) setOpen(null);
            saved(t.saved);
          }}
        />
      )}
    </div>
  );
}

/** The statuses one may choose: «سجل سابق» only to put an imported record back (control panel only). */
const choices = (r: SehhaRequest, admin: boolean) => SEHHA_STATUSES.filter((s) => s !== "archived" || r.status === "archived" || (admin && r.importKey));

/** The staff change what is recent; anything older is only there to look up. */
const viewOnly = (r: SehhaRequest, role: Role) => role === "staff" && Date.now() - Date.parse(r.createdAt) >= STAFF_DAYS * 86_400_000;

function StatusBadge({ r, t }: { r: SehhaRequest; t: SehhaText }) {
  return <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>{t.statuses[r.status]}</span>;
}

/** The status in the table: choosing another one asks who is changing it, then saves. */
function QuickStatus({ r, admin, t, onPick }: { r: SehhaRequest; admin: boolean; t: SehhaText; onPick: (status: SehhaStatus) => void }) {
  return (
    <select
      value={r.status}
      aria-label={`${t.changeStatus}: ${r.patientName}`}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onPick(e.target.value as SehhaStatus)}
      className={`max-w-full cursor-pointer rounded-full border-0 py-1 pe-6 ps-2.5 text-xs font-bold focus:ring-2 focus:ring-primary-300 ${STATUS_STYLE[r.status]}`}
    >
      {choices(r, admin).map((s) => (
        <option key={s} value={s} className="bg-white text-ink-900">
          {t.statuses[s]}
        </option>
      ))}
    </select>
  );
}

/** Who is changing the status picked in the table: typed every time. */
function StatusChange({ r, status, linkKey, t, onClose, onSaved }: { r: SehhaRequest; status: SehhaStatus; linkKey?: string; t: SehhaText; onClose: () => void; onSaved: (by: string) => void }) {
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title={t.changeStatus} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!personName(by)) return setError(t.errors.editor);
          setBusy(true);
          setError("");
          const result = await setSehhaStatusAction({ key: linkKey, id: r.id, status, note, by }).catch(() => ({ ok: false }));
          setBusy(false);
          if (!result.ok) return setError(t.errors.server);
          onSaved(by.trim());
        }}
      >
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink-900">
          <span className="basis-full">{r.patientName}</span>
          <StatusBadge r={r} t={t} />
          <span className="text-ink-400" aria-hidden="true">
            ←
          </span>
          <StatusBadge r={{ ...r, status }} t={t} />
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">{t.yourName}</span>
            <input value={by} onChange={(e) => setBy(e.target.value)} autoFocus required minLength={2} maxLength={60} autoComplete="off" placeholder={t.enteredByPh} className="input" />
          </label>
          <label className="block">
            <span className="label">{t.note}</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} autoComplete="off" className="input" />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm font-bold text-accent-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="btn-primary">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t.save}
          </button>
          <button type="button" onClick={onClose} className="btn-outline">
            {t.cancel}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** A cell of the old spreadsheet that couldn't be read, as it was written. */
function AsWritten({ text }: { text?: string }) {
  return text ? <span className="italic text-ink-500">{text}</span> : <>—</>;
}

function Id({ r }: { r: SehhaRequest }) {
  return r.nationalId ? <>{r.nationalId}</> : <AsWritten text={r.raw?.nationalId} />;
}

function Birth({ r, t }: { r: SehhaRequest; t: SehhaText }) {
  if (!r.birthDate) return <AsWritten text={r.raw?.birthDate} />;
  return (
    <>
      {dmy(r.birthDate)} <span className="text-[11px] text-ink-400">{r.birthCal === "h" ? t.hijri : t.greg}</span>
    </>
  );
}

/** The entry date; "≈" when it wasn't written in full in the old file. */
function Entry({ r, t }: { r: SehhaRequest; t: SehhaText }) {
  return (
    <span title={r.approx?.entryDate ? t.approxHint : undefined}>
      {r.approx?.entryDate && "≈ "}
      {dmy(r.entryDate)}
    </span>
  );
}

function Leave({ r, t }: { r: SehhaRequest; t: SehhaText }) {
  if (!r.leaveFrom) return <AsWritten text={r.raw?.leave} />;
  const n = span(r.leaveFrom, r.leaveTo);
  // The old file often gives one day and the length in the notes ("يومين"): it isn't "1 day" then.
  const known = r.kind === "leave" && (r.leaveTo || r.status !== "archived");
  return (
    <span className="tabular-nums" title={r.approx?.leave ? t.approxHint : undefined}>
      {r.approx?.leave && "≈ "}
      {dmy(r.leaveFrom)}
      {r.leaveTo && ` ← ${dmy(r.leaveTo)}`}
      {known && <span className="text-[11px] text-ink-400"> ({n} {n === 1 ? t.day : t.days})</span>}
      {r.approx?.leave && r.raw?.leave && (
        <span className="block text-[11px] text-ink-400">
          {t.written}: <bdi>{r.raw.leave.replace(/^(\d{1,2})\.0+$/, "$1")}</bdi>
        </span>
      )}
    </span>
  );
}

/** A dialog: a bottom sheet on phones, a centred panel on wider screens. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:max-w-3xl sm:rounded-3xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-ink-950">{title}</h2>
          <button type="button" onClick={onClose} aria-label="×" className="rounded-full p-1.5 text-ink-500 hover:bg-ink-50">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function RequestForm({
  request,
  tab,
  tabs,
  linkKey,
  doctors,
  t,
  onClose,
  onSaved,
}: {
  request?: SehhaRequest;
  tab: SehhaTab;
  /** Where it may go: the branch's floors (the control panel can also move it to the other branch). */
  tabs: readonly SehhaTab[];
  linkKey?: string;
  doctors: string[];
  t: SehhaText;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = riyadhDay(new Date());
  // By name, not by title (د. / أ.د.).
  const sorted = useMemo(() => [...new Set(doctors)].sort((a, b) => bareName(a).localeCompare(bareName(b), "ar")), [doctors]);
  const [v, setV] = useState(() => ({
    tab: request?.tab ?? tab,
    entryDate: request?.entryDate ?? today,
    fileNo: request?.fileNo ?? "",
    patientName: request?.patientName ?? "",
    nationalId: request?.nationalId || request?.raw?.nationalId || "",
    birthDate: request?.birthDate ?? "",
    profession: request?.profession ?? "",
    employer: request?.employer ?? "",
    doctor: request && request.doctor !== "—" ? request.doctor : "",
    kind: request?.kind ?? "leave",
    leaveFrom: request ? request.leaveFrom : today,
    // One day is kept without an end; the old file's records may just not say it.
    leaveTo: request?.leaveTo ?? (request && request.kind === "leave" && !request.importKey ? request.leaveFrom : ""),
    enteredBy: request?.enteredBy ?? "",
    notes: request?.notes ?? "",
  }));
  // Who entered it stays as it was; whoever changes it now writes their own name.
  const [editor, setEditor] = useState("");
  const [leaveCal, setLeaveCal] = useState<DateValue["cal"]>("g");
  const [birthCal, setBirthCal] = useState<DateValue["cal"]>(request?.birthDate ? request.birthCal : "g");
  // The companion's fields open with a switch, and are only sent while it is on.
  const [companion, setCompanion] = useState(() => {
    const c = request?.companion;
    return {
      open: Boolean(c),
      name: c?.name ?? "",
      nationalId: c?.nationalId ?? "",
      relation: (c?.relation ?? "") as string,
      birthDate: c?.birthDate ?? "",
      birthCal: (c?.birthCal ?? "g") as DateValue["cal"],
      profession: c?.profession ?? "",
      employer: c?.employer ?? "",
    };
  });
  const companionBirth = useMemo<DateValue>(() => ({ date: companion.birthDate, cal: companion.birthCal }), [companion.birthDate, companion.birthCal]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    const result = await saveSehhaRequestAction({ ...v, companion: companion.open ? companion : undefined, key: linkKey, id: request?.id, editor }).catch(() => ({ ok: false as const, error: "server" as const }));
    setSaving(false);
    if (!result.ok) return setError(t.errors[result.error]);
    onSaved();
  }

  const birth = useMemo<DateValue>(() => ({ date: v.birthDate, cal: birthCal }), [v.birthDate, birthCal]);
  type Day = "entryDate" | "leaveFrom" | "leaveTo";
  const day = (k: Day): DateValue => ({ date: v[k], cal: "g" });
  // Kept as Gregorian days, whichever calendar they were picked in.
  const setDay = (k: Day) => (x: DateValue) => setV((all) => ({ ...all, [k]: convertDate(x, "g") }));
  const leaveDates = { hijri: true, shown: leaveCal, onShown: setLeaveCal, years: [request?.importKey ? 10 : 1, 1] as [number, number] };

  const caption = (label: string, optional = false) => (
    <span className="label">
      {label} {optional && <span className="text-xs font-normal text-ink-400">({t.optional})</span>}
    </span>
  );
  const field = (k: keyof typeof v, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <label className="block min-w-0">
      {caption(label, !props.required && !props.disabled)}
      <input value={v[k]} onChange={set(k)} className="input" {...props} />
      {hint && <span className="mt-1 block text-[11px] text-ink-400">{hint}</span>}
    </label>
  );
  const companionField = (k: "name" | "nationalId" | "profession" | "employer", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block min-w-0">
      {caption(label, !props.required)}
      <input value={companion[k]} onChange={(e) => setCompanion((c) => ({ ...c, [k]: e.target.value }))} autoComplete="off" className="input" {...props} />
    </label>
  );

  return (
    <Sheet title={request ? t.editRequest : t.newRequest} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className={`grid gap-3 ${tabs.length > 1 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {tabs.length > 1 && (
            <label className="block">
              <span className="label">{t.col.tab}</span>
              <select value={v.tab} onChange={set("tab")} className="input">
                {tabs.map((x) => (
                  <option key={x} value={x}>
                    {t.tabs[x]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <DateField label={t.col.entryDate} value={day("entryDate")} onChange={setDay("entryDate")} t={t} required max={today} />
          {field("fileNo", t.col.fileNo, { inputMode: "numeric", dir: "ltr", maxLength: 20 })}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">{field("patientName", t.col.patientName, { required: true, maxLength: 80, autoComplete: "off" })}</div>
          {field("nationalId", t.col.nationalId, { required: true, inputMode: "numeric", dir: "ltr", maxLength: 20, autoComplete: "off" }, t.idHint)}
          <DateField
            label={t.col.birthDate}
            value={birth}
            onChange={(x) => {
              setBirthCal(x.cal);
              setV((all) => ({ ...all, birthDate: x.date }));
            }}
            t={t}
            hijri
            required
            min="1900-01-01"
            max={today}
            written={request?.raw?.birthDate}
          />
          <div>
            <span className="label">{t.col.doctor}</span>
            <DoctorPicker value={v.doctor} onChange={(doctor) => setV((x) => ({ ...x, doctor }))} doctors={sorted} t={t} />
          </div>
          {field("profession", t.col.profession, { maxLength: 60 })}
          <div className="sm:col-span-2">{field("employer", t.col.employer, { maxLength: 80 })}</div>
        </div>

        <fieldset className="rounded-2xl bg-ink-50/60 p-3 sm:p-4">
          <div className="flex gap-1 rounded-xl bg-white p-1 shadow-sm">
            {SEHHA_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={v.kind === k}
                onClick={() => setV((x) => ({ ...x, kind: k }))}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold ${v.kind === k ? "bg-ink-950 text-white" : "text-ink-600 hover:bg-ink-50"}`}
              >
                {t.kinds[k]}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <DateField
              label={v.kind === "leave" ? t.leaveFrom : t.visitDay}
              value={day("leaveFrom")}
              onChange={setDay("leaveFrom")}
              t={t}
              {...leaveDates}
              required
              written={request?.raw?.leave}
            />
            {v.kind === "leave" && <DateField label={t.leaveTo} value={day("leaveTo")} onChange={setDay("leaveTo")} t={t} {...leaveDates} required={!request?.importKey} min={v.leaveFrom} />}
          </div>
          {v.kind === "leave" && v.leaveFrom && v.leaveTo >= v.leaveFrom && (
            <p className="mt-2 text-xs font-bold text-primary-800">
              {span(v.leaveFrom, v.leaveTo)} {span(v.leaveFrom, v.leaveTo) === 1 ? t.day : t.days}
            </p>
          )}
        </fieldset>

        <div className="rounded-2xl ring-1 ring-ink-100">
          <button
            type="button"
            role="switch"
            aria-checked={companion.open}
            aria-label={t.companionSwitch}
            onClick={() => setCompanion((c) => ({ ...c, open: !c.open }))}
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-start hover:bg-ink-50/60"
          >
            <UserPlus className="h-5 w-5 shrink-0 text-primary-700" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-ink-900">{t.companionSwitch}</span>
              <span className="block text-[11px] text-ink-500">{t.companionHint}</span>
            </span>
            <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${companion.open ? "justify-end bg-primary-600" : "justify-start bg-ink-200"}`}>
              <span className="h-6 w-6 rounded-full bg-white shadow" />
            </span>
          </button>
          {companion.open && (
            <div className="space-y-3 px-4 pb-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {companionField("name", t.companionName, { required: true, maxLength: 80 })}
                {companionField("nationalId", t.companionId, { required: true, inputMode: "numeric", dir: "ltr", maxLength: 20 })}
                <label className="block min-w-0">
                  {caption(t.relation, true)}
                  <select value={companion.relation} onChange={(e) => setCompanion((c) => ({ ...c, relation: e.target.value }))} className="input">
                    <option value="">—</option>
                    {SEHHA_RELATIONS.map((x) => (
                      <option key={x} value={x}>
                        {t.relations[x]}
                      </option>
                    ))}
                  </select>
                </label>
                <DateField
                  label={t.companionBirth}
                  value={companionBirth}
                  onChange={(x) => setCompanion((c) => ({ ...c, birthDate: x.date, birthCal: x.cal }))}
                  t={t}
                  hijri
                  min="1900-01-01"
                  max={today}
                />
                {companionField("profession", t.companionProfession, { maxLength: 60 })}
                {companionField("employer", t.companionEmployer, { maxLength: 80 })}
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {request ? (
            <label className="block min-w-0">
              {caption(t.editorName)}
              <input value={editor} onChange={(e) => setEditor(e.target.value)} required minLength={2} maxLength={60} autoComplete="off" placeholder={t.enteredByPh} className="input" />
              <span className="mt-1 block text-[11px] text-ink-500">
                {t.editorHint}
                {request.enteredBy && ` ${t.col.enteredBy}: ${request.enteredBy}`}
              </span>
            </label>
          ) : (
            field("enteredBy", t.col.enteredBy, { required: true, autoComplete: "off", maxLength: 60, placeholder: t.enteredByPh })
          )}
          <label className="block sm:col-span-2">
            {caption(t.col.notes, true)}
            <textarea value={v.notes} onChange={set("notes")} maxLength={300} rows={2} className="input" />
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-accent-50 px-3 py-2 text-sm font-bold text-accent-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? t.saving : t.save}
          </button>
          <button type="button" onClick={onClose} className="btn-outline">
            {t.cancel}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Types the right ID number into a record whose number was damaged, without the rest of the form. */
function CorrectId({ r, linkKey, by, setBy, t, onSaved }: { r: SehhaRequest; linkKey?: string; by: string; setBy: (v: string) => void; t: SehhaText; onSaved: () => void }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const result = await setSehhaIdAction({ key: linkKey, id: r.id, nationalId: id, by }).catch(() => ({ ok: false as const, error: "server" as const }));
        setBusy(false);
        if (!result.ok) return setError(t.errors[result.error]);
        setBy("");
        onSaved();
      }}
      className="mt-4 rounded-2xl bg-accent-50 p-4"
    >
      <label className="mb-3 block">
        <span className="label">{t.yourName}</span>
        <input value={by} onChange={(e) => setBy(e.target.value)} required minLength={2} maxLength={60} autoComplete="off" className="input" />
      </label>
      <label className="block">
        <span className="label">
          {t.rightId} <span className="text-xs font-normal text-ink-500">({r.raw?.nationalId ? <bdi>{`${t.written}: ${r.raw.nationalId}`}</bdi> : t.noId})</span>
        </span>
        <span className="flex gap-2">
          <input value={id} onChange={(e) => setId(e.target.value)} required inputMode="numeric" dir="ltr" maxLength={20} autoComplete="off" className="input min-w-0" />
          <button type="submit" disabled={busy} className="btn-primary shrink-0">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t.save}
          </button>
        </span>
      </label>
      <p className={`mt-1.5 text-xs ${error ? "font-bold text-accent-800" : "text-ink-500"}`} role={error ? "alert" : undefined}>
        {error || t.rightIdHint}
      </p>
    </form>
  );
}

function Details({
  r,
  role,
  linkKey,
  t,
  onClose,
  onEdit,
  onChanged,
}: {
  r: SehhaRequest;
  role: Role;
  linkKey?: string;
  t: SehhaText;
  onClose: () => void;
  onEdit: () => void;
  onChanged: (closeIt: boolean) => void;
}) {
  const manage = role !== "staff";
  const [status, setStatus] = useState<SehhaStatus>(r.status);
  useEffect(() => setStatus(r.status), [r.status]);
  const [note, setNote] = useState("");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = viewOnly(r, role);
  const canEdit = manage || (!locked && SEHHA_EDITABLE.includes(r.status));

  async function update() {
    setBusy(true);
    setError("");
    const result = await setSehhaStatusAction({ key: linkKey, id: r.id, status, note, by }).catch(() => ({ ok: false }));
    setBusy(false);
    if (!result.ok) return setError(t.errors.server);
    setNote("");
    // The next change is asked for a name again.
    setBy("");
    onChanged(false);
  }
  async function remove() {
    if (!personName(by)) return setError(t.errors.editor);
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    const result = await deleteSehhaRequestAction({ key: linkKey, id: r.id, by }).catch(() => ({ ok: false }));
    setBusy(false);
    if (!result.ok) return setError(t.errors.server);
    onChanged(true);
  }

  // Each detail, and what its button copies (nothing for what isn't pasted elsewhere, what
  // couldn't be read, or an estimated date). A leave of several days copies each end.
  const c = r.companion;
  const changed = lastChange(r);
  const hijri = (day: string) => dmy(hijriOf(day).replace(/\//g, "-"));
  const leaveDays = r.leaveFrom && !r.approx?.leave ? [r.leaveFrom, ...(r.leaveTo ? [r.leaveTo] : [])] : [];
  const rows: { label: string; value: ReactNode; copy?: string | string[] }[] = [
    { label: t.col.patientName, value: r.patientName, copy: r.patientName },
    { label: t.col.nationalId, value: <bdi><Id r={r} /></bdi>, copy: r.nationalId },
    { label: t.col.birthDate, value: <Birth r={r} t={t} />, copy: pasteDay(r.birthDate) },
    { label: t.col.fileNo, value: r.fileNo ?? "—", copy: r.fileNo },
    { label: t.col.profession, value: r.profession ?? "—", copy: r.profession },
    { label: t.col.employer, value: r.employer ?? "—", copy: r.employer },
    { label: t.col.doctor, value: r.doctor, copy: r.doctor === "—" ? undefined : r.doctor },
    { label: t.col.leave, value: (
        <>
          <Leave r={r} t={t} />
          {leaveDays.length > 0 && (
            <span className="block text-xs text-ink-500">
              {leaveDays.map(hijri).join(" ← ")} {t.hijri}
            </span>
          )}
        </>
      ), copy: leaveDays.map(pasteDay) },
    { label: t.col.kind, value: t.kinds[r.kind] },
    { label: t.col.tab, value: t.tabs[r.tab] },
    ...(c
      ? [
          { label: t.companionName, value: c.relation ? `${c.name} (${t.relations[c.relation]})` : c.name, copy: c.name },
          { label: t.companionId, value: <bdi>{c.nationalId}</bdi>, copy: c.nationalId },
          { label: t.companionBirth, value: c.birthDate ? `${dmy(c.birthDate)} ${c.birthCal === "h" ? t.hijri : t.greg}` : "—", copy: pasteDay(c.birthDate ?? "") },
          { label: t.companionProfession, value: c.profession ?? "—", copy: c.profession },
          { label: t.companionEmployer, value: c.employer ?? "—", copy: c.employer },
        ]
      : []),
    { label: t.col.entryDate, value: <Entry r={r} t={t} /> },
    { label: t.col.enteredBy, value: r.enteredBy || "—" },
    ...(changed ? [{ label: t.lastChange, value: `${changed.by} · ${when(changed.at)}` }] : []),
    { label: t.col.notes, value: r.notes ?? "—", copy: r.notes },
  ];

  return (
    <Sheet title={r.patientName} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[r.status]}`}>{t.statuses[r.status]}</span>
        {canEdit && (
          <button type="button" onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-3 py-1 text-xs font-bold text-ink-800 hover:bg-ink-100">
            <Pencil className="h-3.5 w-3.5" />
            {t.edit}
          </button>
        )}
        <CopyButton text={requestText(r, t)} label={t.copyAll} done={t.copied}>
          {t.copyAll}
        </CopyButton>
      </div>
      {manage && !r.nationalId && <CorrectId r={r} linkKey={linkKey} by={by} setBy={setBy} t={t} onSaved={() => onChanged(false)} />}
      <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map(({ label, value, copy }) => {
          const values = (Array.isArray(copy) ? copy : [copy]).filter((x): x is string => Boolean(x));
          return (
            <div key={label} className="flex min-w-0 items-center justify-between gap-3 border-b border-ink-50 pb-2">
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-ink-500">{label}</dt>
                <dd className="mt-0.5 break-words text-sm font-semibold text-ink-900">{value}</dd>
              </div>
              {values.length > 0 && (
                <span className="flex shrink-0 gap-1.5">
                  {values.map((x, i) => {
                    const end = values.length > 1 ? (i ? t.copyTo : t.copyFrom) : "";
                    return (
                      <span key={i} className="flex flex-col items-center">
                        <CopyButton text={x} label={`${t.copy} ${label}${end && ` (${end})`}`} done={t.copied} />
                        {end && <span className="text-[10px] font-bold text-ink-500">{end}</span>}
                      </span>
                    );
                  })}
                </span>
              )}
            </div>
          );
        })}
      </dl>

      {!locked && (
        <div className="mt-5 rounded-2xl bg-ink-50/60 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="label">{t.changeStatus}</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as SehhaStatus)} className="input">
                {choices(r, role === "admin").map((s) => (
                  <option key={s} value={s}>
                    {t.statuses[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">{t.yourName}</span>
              <input value={by} onChange={(e) => setBy(e.target.value)} maxLength={60} required autoComplete="off" className="input" />
            </label>
            <label className="block">
              <span className="label">{t.note}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="input" />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={update} disabled={busy || (status === r.status && !note.trim()) || !personName(by)} className="btn-primary">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t.apply}
            </button>
            {!personName(by) && <span className="text-xs font-bold text-accent-800">{t.errors.editor}</span>}
            {manage && (
              <button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1.5 text-sm font-bold text-accent-800 hover:underline">
                <Trash2 className="h-4 w-4" />
                {t.delete}
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-accent-800">
          {error}
        </p>
      )}

      <h3 className="mt-5 text-sm font-bold text-ink-700">{t.history}</h3>
      <ol className="mt-2 space-y-1.5 text-xs text-ink-600">
        {[...r.history].reverse().map((h, i) => (
          <li key={i} className="flex flex-wrap gap-x-2">
            <span className="tabular-nums text-ink-400" dir="ltr">
              {when(h.at)}
            </span>
            <span className="font-semibold text-ink-800">{h.by}</span>
            <span>{h.edit ? t.edited : h.status === "new" && i === r.history.length - 1 ? t.created : ""}</span>
            {h.status && !(h.status === "new" && i === r.history.length - 1) && <span className="font-bold">{t.statuses[h.status]}</span>}
            {h.note && <span className="w-full text-ink-500">“{h.note}”</span>}
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
