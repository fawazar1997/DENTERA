import Link from "next/link";
import { CalendarCheck, ClipboardList, Target, TrendingUp, Users } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { CoordinatorPerf, CoordinatorsView as View, DoctorPerf } from "@/lib/coordinatorData";

const AR = {
  month: "الشهر",
  show: "عرض",
  noCoordinators: "لا توجد منسقات أو توزيع لهذا الشهر. يُضاف التوزيع من لوحة التحكم ← المنسقات ← التوزيع.",
  revenue: "إجمالي الإيراد ر.س",
  ofTarget: "من هدف",
  achievement: "تحقيق الهدف",
  reached: (n: number, m: number) => `حقق الهدف ${n} من ${m} أطباء`,
  appts: "إجمالي المواعيد",
  plans: "خطط العلاج",
  overview: "نظرة عامة على الأطباء",
  head: ["الطبيب", "المواعيد", "عدم الحضور", "مرضى جدد", "خطط العلاج", "الهدف ر.س", "الإيراد ر.س", "تحقيق الهدف"],
  bars: "نسبة تحقيق الهدف حسب الطبيب، والشريط الممتلئ يعني تحقيق الهدف كاملاً",
  caption: "تحقيق الهدف هو الإيراد مقسوماً على الهدف الشهري، ويظهر بلون مختلف تحت 60%، وعدم الحضور بلون مختلف عند 10% فأكثر.",
  doctors: "تفاصيل الأطباء",
  apptTable: "المواعيد والحضور",
  salesTable: "المبيعات والتحصيل",
  count: "العدد",
  pct: "النسبة",
  value: "القيمة",
  days: "أيام العمل",
  confirmed: "مؤكدة",
  completed: "مكتملة غادر العيادة",
  noShow: "لم يحضر",
  cancelled: "ملغاة",
  rescheduled: "إعادة جدولة",
  wait: "متوسط الانتظار بالدقائق",
  inside: "متوسط مدة الزيارة بالدقائق",
  invoices: "عدد الفواتير",
  avgInvoice: "متوسط الفاتورة ر.س",
  target: "الهدف الشهري ر.س",
  planValue: "قيمة خطط العلاج ر.س",
  notStarted: "خطط لم يبدأ تنفيذها",
  collected: "المحصّل من الخطط ر.س",
  collection: "نسبة التحصيل",
  newPatients: "مرضى جدد",
  startedPlan: (n: number) => `بدأ منهم ${n} خطة علاج`,
  within: (n: number) => `خلال ${n} يوم عمل`,
  worth: (v: string) => `بقيمة ${v} ر.س`,
  ofTargetPct: (p: string) => `بنسبة ${p} من الهدف`,
  sales: "المبيعات ر.س",
  split: (a: number, ar: string, k: number, kr: string) => `الأرقام تشمل الفرعين: أبها ${a} موعداً بإيراد ${ar} ر.س، وخميس مشيط ${k} موعداً بإيراد ${kr} ر.س`,
  partial: (from: string, to: string) => `محسوب من ${from} إلى ${to} حسب التوزيع، والهدف بنسبة هذه الأيام من الشهر`,
  branches: { abha: "أبها", khamis: "خميس مشيط", both: "الفرعين" } as Record<string, string>,
  unassigned: "أطباء لهم نشاط هذا الشهر بلا منسقة",
  unassignedHead: ["الطبيب", "المواعيد", "الإيراد ر.س"],
  pending: "تظهر بعد أول جلب لها من النظام",
  missing: { appts: "المواعيد", sales: "المبيعات", plans: "خطط العلاج", newPatients: "المرضى الجدد", wait: "أوقات الانتظار والزيارة" } as Record<string, string>,
  notYet: "بيانات لم تصل بعد لهذا الشهر:",
};
type T = typeof AR;
const EN: T = {
  month: "Month",
  show: "Show",
  noCoordinators: "No coordinators or assignments for this month. Assignments are added in the control panel → Coordinators → Assignments.",
  revenue: "Total revenue (SAR)",
  ofTarget: "of a target of",
  achievement: "Target achievement",
  reached: (n, m) => `${n} of ${m} doctors reached their target`,
  appts: "Total appointments",
  plans: "Treatment plans",
  overview: "Doctors at a glance",
  head: ["Doctor", "Appointments", "No-show", "New patients", "Plans", "Target", "Revenue", "Achievement"],
  bars: "Target achievement by doctor; a full bar means the target was reached",
  caption: "Achievement is revenue divided by the monthly target, highlighted under 60%; no-show is highlighted at 10% or more.",
  doctors: "Doctors in detail",
  apptTable: "Appointments and attendance",
  salesTable: "Sales and collection",
  count: "Count",
  pct: "Share",
  value: "Value",
  days: "Working days",
  confirmed: "Confirmed",
  completed: "Completed (left)",
  noShow: "No-show",
  cancelled: "Cancelled",
  rescheduled: "Rescheduled",
  wait: "Average wait (min)",
  inside: "Average visit (min)",
  invoices: "Invoices",
  avgInvoice: "Average invoice",
  target: "Monthly target",
  planValue: "Plans value",
  notStarted: "Plans not started",
  collected: "Collected from plans",
  collection: "Collection rate",
  newPatients: "New patients",
  startedPlan: (n) => `${n} of them started a plan`,
  within: (n) => `over ${n} working days`,
  worth: (v) => `worth ${v} SAR`,
  ofTargetPct: (p) => `${p} of the target`,
  sales: "Sales (SAR)",
  split: (a, ar, k, kr) => `Both branches: Abha ${a} appointments, revenue ${ar} SAR; Khamis Mushait ${k} appointments, revenue ${kr} SAR`,
  partial: (from, to) => `Counted from ${from} to ${to} by the assignment; the target is prorated to those days`,
  branches: { abha: "Abha", khamis: "Khamis Mushait", both: "Both branches" },
  unassigned: "Doctors with activity this month and no coordinator",
  unassignedHead: ["Doctor", "Appointments", "Revenue (SAR)"],
  pending: "Shown after the first fetch from the system",
  missing: { appts: "appointments", sales: "sales", plans: "treatment plans", newPatients: "new patients", wait: "waiting and visit times" },
  notYet: "Data not in yet for this month:",
};

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 1000) / 10}%`);
const dmy = (d: string) => `⁦${d.split("-").reverse().join("-")}⁩`;
const monthName = (m: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));

/**
 * The coordinators' monthly dashboard: per coordinator, her doctors' appointments, sales against
 * target, treatment plans and new patients (control panel and the supervisor link).
 */
export function CoordinatorsView({
  view,
  locale,
  coordinatorId,
  months,
  href,
}: {
  view: View;
  locale: Locale;
  coordinatorId?: string;
  months: string[];
  href: (q: { month?: string; c?: string }) => string;
}) {
  const t = locale === "ar" ? AR : EN;
  const current = view.coordinators.find((c) => c.id === coordinatorId) ?? view.coordinators[0];
  const missing = (Object.keys(view.has) as (keyof View["has"])[]).filter((k) => !view.has[k]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex items-center gap-2">
          {current && <input type="hidden" name="c" value={current.id} />}
          <input type="hidden" name="tab" value="perf" />
          <label htmlFor="coord-month" className="text-sm font-bold text-ink-700">
            {t.month}
          </label>
          <select id="coord-month" name="month" defaultValue={view.month} className="input !w-auto py-2 text-sm">
            {[...new Set([...months, view.month])]
              .sort()
              .reverse()
              .map((m) => (
                <option key={m} value={m}>
                  {monthName(m, locale)}
                </option>
              ))}
          </select>
          <button className="btn-outline py-2 text-sm">{t.show}</button>
        </form>
      </div>
      {missing.length > 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          {t.notYet} {missing.map((k) => t.missing[k]).join("، ")} — {t.pending}
        </p>
      )}
      {!current ? (
        <p className="card px-4 py-8 text-center text-ink-500">{t.noCoordinators}</p>
      ) : (
        <>
          <nav className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card">
            {view.coordinators.map((c) => (
              <Link
                key={c.id}
                href={href({ c: c.id })}
                scroll={false}
                aria-current={c.id === current.id ? "page" : undefined}
                className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold ${c.id === current.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-50"}`}
              >
                {c.name}
                <span className="ms-1.5 text-xs font-semibold opacity-70">{c.doctors.length}</span>
              </Link>
            ))}
          </nav>
          <Coordinator c={current} t={t} locale={locale} month={view.month} />
        </>
      )}
      {view.unassigned.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-bold text-ink-800">
            {t.unassigned} ({view.unassigned.length})
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-sm">
              <thead>
                <tr className="text-xs text-ink-500">
                  {t.unassignedHead.map((h) => (
                    <th key={h} className="px-2 py-1.5 text-start font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {view.unassigned.map((u) => (
                  <tr key={u.name}>
                    <td className="px-2 py-1.5 font-semibold text-ink-800">{u.name}</td>
                    <td className="px-2 py-1.5 tabular-nums">{u.appts}</td>
                    <td className="px-2 py-1.5 tabular-nums">{n0(u.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

function Coordinator({ c, t, locale, month }: { c: CoordinatorPerf; t: T; locale: Locale; month: string }) {
  const k = c.totals;
  const warnAch = (v: number | null) => v !== null && v < 0.6;
  const noShowRate = (d: DoctorPerf) => (d.appts.total ? d.appts.noShow / d.appts.total : null);
  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: t.revenue, value: n0(k.revenue), sub: `${t.ofTarget} ${n0(k.target)}`, icon: TrendingUp },
          { label: t.achievement, value: pct(k.achievement), sub: t.reached(k.reached, c.doctors.length), icon: Target, warn: warnAch(k.achievement) },
          { label: t.appts, value: n0(k.appts), sub: "", icon: CalendarCheck },
          { label: t.plans, value: n0(k.plans), sub: k.planValue ? t.worth(n0(k.planValue)) : "", icon: ClipboardList },
        ].map((x) => (
          <section key={x.label} className="card min-w-0 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink-500">
              <x.icon className="h-3.5 w-3.5 text-primary-600" />
              {x.label}
            </p>
            <p dir="ltr" className={`mt-1 text-end text-2xl font-extrabold tabular-nums ${x.warn ? "text-accent-800" : "text-ink-950"}`}>
              {x.value}
            </p>
            {x.sub && <p className="mt-0.5 text-xs text-ink-500">{x.sub}</p>}
          </section>
        ))}
      </div>

      {/* Achievement bars */}
      {c.doctors.length > 0 && (
        <section className="card p-5">
          <p className="mb-3 text-xs font-bold text-ink-600">{t.bars}</p>
          <ul className="space-y-1.5">
            {c.doctors.map((d) => {
              const v = d.achievement ?? 0;
              const color = v >= 1 ? "bg-primary-500" : v >= 0.6 ? "bg-ink-900" : "bg-accent-300";
              return (
                <li key={d.assignmentId} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-2 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4rem]">
                  <span className="truncate font-semibold text-ink-800">{d.name}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-ink-100">
                    <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.min(v, 1) * 100}%` }} />
                  </span>
                  <span dir="ltr" className={`text-end font-bold tabular-nums ${warnAch(d.achievement) ? "text-accent-800" : "text-ink-900"}`}>
                    {pct(d.achievement)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Overview */}
      <section className="card min-w-0 p-5">
        <h3 className="font-extrabold text-ink-950">
          {t.overview} — {c.name} · {monthName(month, locale)}
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                {t.head.map((h) => (
                  <th key={h} className="whitespace-nowrap px-2 py-2 text-start font-bold first:rounded-s-lg last:rounded-e-lg">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {c.doctors.map((d) => (
                <tr key={d.assignmentId} className="odd:bg-sand-50/60">
                  <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-900">
                    {d.name}
                    {d.branch !== "abha" && <span className="ms-1 text-[11px] font-semibold text-ink-500">({t.branches[d.branch]})</span>}
                  </td>
                  <td className="px-2 py-2 tabular-nums">{n0(d.appts.total)}</td>
                  <td className={`px-2 py-2 tabular-nums ${(noShowRate(d) ?? 0) >= 0.1 ? "font-bold text-accent-800" : ""}`}>{pct(noShowRate(d))}</td>
                  <td className="px-2 py-2 tabular-nums">{d.newPatients ? d.newPatients.count : "—"}</td>
                  <td className="px-2 py-2 tabular-nums">{d.plans ? d.plans.count : "—"}</td>
                  <td className="px-2 py-2 tabular-nums">{n0(d.target)}</td>
                  <td className="px-2 py-2 tabular-nums">{n0(d.sales.revenue)}</td>
                  <td className={`px-2 py-2 font-bold tabular-nums ${warnAch(d.achievement) ? "text-accent-800" : "text-ink-900"}`}>{pct(d.achievement)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-500">{t.caption}</p>
      </section>

      {/* Each doctor */}
      <h3 className="flex items-center gap-2 pt-1 font-extrabold text-ink-950">
        <Users className="h-5 w-5 text-primary-600" />
        {t.doctors}
      </h3>
      <div className="space-y-2">
        {c.doctors.map((d) => (
          <DoctorCard key={d.assignmentId} d={d} t={t} />
        ))}
      </div>
    </div>
  );
}

function DoctorCard({ d, t }: { d: DoctorPerf; t: T }) {
  const a = d.appts;
  const share = (n: number) => (a.total ? pct(n / a.total) : "—");
  const apptRows: [string, number | string, string][] = [
    [t.days, a.days, ""],
    [t.confirmed, a.confirmed, share(a.confirmed)],
    [t.completed, a.completed, share(a.completed)],
    [t.noShow, a.noShow, share(a.noShow)],
    [t.cancelled, a.cancelled, share(a.cancelled)],
    [t.rescheduled, a.rescheduled, share(a.rescheduled)],
    [t.wait, a.waitAvg ?? "—", ""],
    [t.inside, a.insideAvg ?? "—", ""],
  ];
  const salesRows: [string, string, boolean?][] = [
    [t.invoices, n0(d.sales.invoices)],
    [t.avgInvoice, d.sales.avgInvoice === null ? "—" : n0(d.sales.avgInvoice)],
    [t.target, n0(d.target)],
    [t.achievement, pct(d.achievement), d.achievement !== null && d.achievement < 0.6],
    [t.planValue, d.plans ? n0(d.plans.value) : "—"],
    [t.notStarted, d.plans ? n0(d.plans.notStarted) : "—"],
    [t.collected, d.plans ? n0(d.plans.paid) : "—"],
    [t.collection, d.plans ? pct(d.plans.collection) : "—"],
  ];
  const noShowWarn = a.total > 0 && a.noShow / a.total >= 0.1;
  return (
    <details className="card overflow-hidden">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-ink-50/60">
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-ink-950">{d.name}</span>
          {d.other && <span className="block text-xs text-ink-500">{d.other}</span>}
        </span>
        <span className="text-xs text-ink-500">{t.branches[d.branch]}</span>
        <span dir="ltr" className={`font-extrabold tabular-nums ${d.achievement !== null && d.achievement < 0.6 ? "text-accent-800" : "text-ink-950"}`}>
          {pct(d.achievement)}
        </span>
      </summary>
      <div className="space-y-4 border-t border-ink-100 px-4 py-4">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            { label: t.appts, value: n0(a.total), sub: t.within(a.days) },
            { label: t.plans, value: d.plans ? n0(d.plans.count) : "—", sub: d.plans ? t.worth(n0(d.plans.value)) : t.pending },
            { label: t.sales, value: n0(d.sales.revenue), sub: t.ofTargetPct(pct(d.achievement)) },
            { label: t.newPatients, value: d.newPatients ? n0(d.newPatients.count) : "—", sub: d.newPatients ? t.startedPlan(d.newPatients.startedPlan) : t.pending },
          ].map((x) => (
            <div key={x.label} className="rounded-xl bg-ink-50 px-3 py-2.5">
              <p className="text-xs text-ink-500">{x.label}</p>
              <p dir="ltr" className="text-end text-xl font-extrabold tabular-nums text-ink-950">
                {x.value}
              </p>
              <p className="text-[11px] text-ink-500">{x.sub}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                <th className="rounded-s-lg px-2 py-1.5 text-start">{t.apptTable}</th>
                <th className="px-2 py-1.5 text-start">{t.count}</th>
                <th className="rounded-e-lg px-2 py-1.5 text-start">{t.pct}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {apptRows.map(([label, v, p]) => (
                <tr key={label} className="odd:bg-sand-50/60">
                  <td className="px-2 py-1.5 text-ink-800">{label}</td>
                  <td className={`px-2 py-1.5 tabular-nums ${label === t.noShow && noShowWarn ? "font-bold text-accent-800" : ""}`}>{v}</td>
                  <td className={`px-2 py-1.5 tabular-nums ${label === t.noShow && noShowWarn ? "font-bold text-accent-800" : ""}`}>{p}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                <th className="rounded-s-lg px-2 py-1.5 text-start">{t.salesTable}</th>
                <th className="rounded-e-lg px-2 py-1.5 text-start">{t.value}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {salesRows.map(([label, v, warn]) => (
                <tr key={label} className="odd:bg-sand-50/60">
                  <td className="px-2 py-1.5 text-ink-800">{label}</td>
                  <td className={`px-2 py-1.5 tabular-nums ${warn ? "font-bold text-accent-800" : ""}`}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(d.split || d.partial) && (
          <div className="space-y-1 rounded-lg border-s-4 border-accent-300 bg-accent-100/50 px-3 py-2 text-xs text-ink-800">
            {d.split && <p>{t.split(d.split.abha.appts, n0(d.split.abha.revenue), d.split.khamis.appts, n0(d.split.khamis.revenue))}</p>}
            {d.partial && <p>{t.partial(dmy(d.from), dmy(d.to))}</p>}
          </div>
        )}
      </div>
    </details>
  );
}
