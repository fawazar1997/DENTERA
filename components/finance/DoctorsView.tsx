import Link from "next/link";
import { CheckCircle2, Clock, Percent, Stethoscope } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { OpsData } from "@/lib/opsData";
import type { CommissionsView } from "@/lib/commissionView";
import { commissionText, dmy, money, monthName as commMonth } from "@/lib/commissionText";
import { Breakdown } from "@/components/commissions/Breakdown";
import { LastUpdate } from "./LastUpdate";
import { OpsDoctorCards } from "./OpsView";

type Branch = "all" | "abha" | "khamis";

/**
 * The share links' «الأطباء» tab: everything about the doctors on one page — the month's
 * commissions (approved, or an estimate before approval), the year so far, and the per-doctor
 * operating tables (patients, productivity, attendance, discounts).
 */
export function DoctorsView({
  view,
  ops,
  locale,
  branch,
  months,
  href,
  lastUpdate,
}: {
  view: CommissionsView;
  ops: OpsData;
  locale: Locale;
  branch: Branch;
  months: string[];
  href: (q: { month?: string; branch?: Branch }) => string;
  lastUpdate?: string;
}) {
  const t = commissionText(locale);
  const ar = locale === "ar";
  const approved = Boolean(view.approvedAt);
  const sum = (k: "netRevenue" | "rateAmount" | "net") => view.lines.reduce((s, l) => s + l[k], 0);
  const paid = view.lines.reduce((s, l) => s + (l.paid?.amount ?? 0), 0);
  const unpaid = approved ? view.lines.filter((l) => !l.paid && l.net > 0).reduce((s, l) => s + l.net, 0) : null;
  const branchName = (b: string) => (b === "khamis" ? t.khamis : b === "abha" ? t.abha : ar ? "الكل" : "All");
  const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
  const Money = ({ v, strong }: { v: number; strong?: boolean }) => (
    <span dir="ltr" className={`tabular-nums ${strong ? "font-extrabold" : ""} ${v < 0 ? "text-accent-800" : ""}`}>
      {v < 0 ? "−" : ""}
      {money(Math.abs(v))}
    </span>
  );

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[28px] border border-ink-100 bg-white shadow-card">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-primary-500 via-primary-300 to-primary-900 ltr:bg-gradient-to-r" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4 p-6 sm:p-7">
          <div className="min-w-0">
            <p className="text-sm font-bold text-primary-700">{ar ? "الأطباء" : "Doctors"}</p>
            <h2 className="mt-1 text-2xl font-extrabold text-ink-950 sm:text-3xl">{commMonth(view.month, locale)}</h2>
            <div className="mt-2">
              <LastUpdate at={lastUpdate} locale={locale} />
            </div>
          </div>
          <form method="get" className="flex w-full items-center gap-2 sm:w-auto">
            <input type="hidden" name="tab" value="doctors" />
            {branch !== "all" && <input type="hidden" name="branch" value={branch} />}
            <label className="text-xs font-bold text-ink-600" htmlFor="doc-month">
              {t.month}
            </label>
            <select id="doc-month" name="month" defaultValue={view.month} className="input h-10 min-w-0 flex-1 py-1 text-sm sm:w-auto sm:flex-none">
              {[...new Set([...months, view.month])]
                .sort()
                .reverse()
                .map((m) => (
                  <option key={m} value={m}>
                    {commMonth(m, locale)}
                  </option>
                ))}
            </select>
            <button type="submit" className="btn-outline h-10 shrink-0 px-4 text-sm">
              {t.show}
            </button>
          </form>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-ink-100 bg-sand-50/60 px-4 py-2 sm:px-6">
          {(["all", "abha", "khamis"] as const).map((b) => (
            <Link
              key={b}
              href={href({ branch: b })}
              scroll={false}
              aria-current={branch === b ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold ${branch === b ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-white"}`}
            >
              {branchName(b)}
            </Link>
          ))}
        </nav>
      </section>

      {/* Commissions */}
      <section className="card min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-ink-950">
            <Percent className="h-5 w-5 text-primary-600" />
            {t.title}
          </h3>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${approved ? "bg-primary-100 text-primary-900" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"}`}>
            {approved ? `${t.approved} ${dmy(view.approvedAt!)}` : t.estimate}
          </span>
        </div>
        {view.lines.length === 0 ? (
          <p className="mt-4 rounded-lg bg-ink-50 px-4 py-5 text-center text-sm text-ink-500">{view.hasRules ? t.noData : t.noDoctors}</p>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm lg:grid-cols-5">
              {[
                { label: t.netRevenue, v: sum("netRevenue") },
                { label: t.rateAmount, v: sum("rateAmount") },
                { label: t.net, v: sum("net") },
                { label: t.paid, v: paid },
                ...(unpaid !== null ? [{ label: t.totalDue, v: unpaid }] : []),
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-ink-50 px-3 py-2.5">
                  <dt className="text-xs text-ink-500">{k.label}</dt>
                  <dd className="text-end text-lg text-ink-950">
                    <Money v={k.v} strong />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[46rem] text-sm">
                <thead>
                  <tr className="border-b border-ink-100 text-xs text-ink-500">
                    {[t.doctors, t.branch, t.netRevenue, t.rate, t.rateAmount, t.share, t.fixed, t.net, t.status].map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-2 text-start font-bold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-50">
                  {view.lines.map((l) => (
                    <tr key={l.doctorId}>
                      <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-900">{l.name}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-ink-600">{branchName(l.branch)}</td>
                      <td className="px-2 py-2">
                        <Money v={l.netRevenue} />
                      </td>
                      <td className="px-2 py-2 tabular-nums">{pct(l.rate)}</td>
                      <td className="px-2 py-2">
                        <Money v={l.rateAmount} />
                      </td>
                      <td className="px-2 py-2">
                        <Money v={-l.share} />
                      </td>
                      <td className="px-2 py-2">
                        <Money v={-l.fixedTotal} />
                      </td>
                      <td className="px-2 py-2">
                        <Money v={l.net} strong />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs font-bold">
                        {l.paid ? (
                          <span className="inline-flex items-center gap-1 text-primary-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {dmy(l.paid.paidOn)}
                          </span>
                        ) : approved && l.net > 0 ? (
                          <span className="inline-flex items-center gap-1 text-ink-700">
                            <Clock className="h-3.5 w-3.5" />
                            {t.due}
                          </span>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="mt-4 rounded-xl bg-ink-50/60 p-3">
              <summary className="cursor-pointer text-sm font-bold text-primary-800">{ar ? "تفاصيل حساب كل طبيب" : "Each doctor's calculation"}</summary>
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {view.lines.map((l) => (
                  <div key={l.doctorId} className="rounded-xl bg-white p-4 shadow-card">
                    <p className="mb-1 font-bold text-ink-950">{l.name}</p>
                    <Breakdown line={l} t={t} />
                  </div>
                ))}
              </div>
            </details>
          </>
        )}
      </section>

      {/* The year so far */}
      {view.year.length > 0 && (
        <section className="card min-w-0 p-5 sm:p-6">
          <h3 className="text-lg font-extrabold text-ink-950">
            {ar ? `المعتمد في ${view.month.slice(0, 4)}` : `Approved in ${view.month.slice(0, 4)}`}
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-xs text-ink-500">
                  {[t.doctors, ar ? "الأشهر المعتمدة" : "Approved months", t.net, t.paid, t.totalDue].map((h) => (
                    <th key={h} className="whitespace-nowrap px-2 py-2 text-start font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {view.year.map((y) => (
                  <tr key={y.doctorId}>
                    <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-900">{y.name}</td>
                    <td className="px-2 py-2 tabular-nums">{y.months}</td>
                    <td className="px-2 py-2">
                      <Money v={y.net} />
                    </td>
                    <td className="px-2 py-2">
                      <Money v={y.paid} />
                    </td>
                    <td className="px-2 py-2">
                      <Money v={y.due} strong />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Per-doctor operating figures */}
      <h3 className="flex items-center gap-2 pt-2 text-lg font-extrabold text-ink-950">
        <Stethoscope className="h-5 w-5 text-primary-600" />
        {ar ? `أداء الأطباء — ${commMonth(ops.month, locale)}` : `Doctors' performance — ${commMonth(ops.month, locale)}`}
      </h3>
      <OpsDoctorCards data={ops} locale={locale} />
    </div>
  );
}
