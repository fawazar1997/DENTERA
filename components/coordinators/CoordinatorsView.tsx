import Link from "next/link";
import { CalendarCheck, ClipboardList, Target, TrendingUp, Users } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { CoordinatorPerf, CoordinatorsView as View, DoctorPerf } from "@/lib/coordinatorData";
import { riyadhDate } from "@/lib/financeMetrics";
import { Logo } from "@/components/Logo";
import { PrintButton } from "./PrintButton";

const AR = {
  month: "الشهر",
  show: "عرض",
  noData: "لا توجد أرقام لك في هذه الفترة: لم يُسنَد إليك أطباء فيها بعد.",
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
  pending: "تظهر بعد أول جلب لها من النظام",
  missing: { appts: "المواعيد", sales: "المبيعات", plans: "خطط العلاج", newPatients: "المرضى الجدد", wait: "أوقات الانتظار والزيارة" } as Record<string, string>,
  notYet: "بيانات لم تصل بعد لهذا الشهر:",
  modeMonth: "شهر",
  modeCompare: "مقارنة الأشهر",
  from: "من",
  to: "إلى",
  all: "الكل",
  print: "طباعة",
  printTitle: "أداء المنسقات",
  printed: "طُبع في",
  soFar: "حتى تاريخه",
  metric: "البند",
  change: "التغير عن الشهر السابق",
  changeNote: "التغير بين آخر شهرين. الشهر الجاري لم يكتمل، فتقارَن فيه النسب فقط.",
  points: "نقطة",
  noShowRate: "نسبة عدم الحضور",
  planCollection: "نسبة التحصيل من الخطط",
  doctorsReached: "أطباء حققوا الهدف",
  compareDoctors: "الأطباء شهراً بشهر: تحقيق الهدف والإيراد",
  compareAll: "المنسقات شهراً بشهر: تحقيق الهدف والإيراد",
  notWith: "ليس ضمن توزيعها في هذا الشهر",
  total: "الإجمالي",
  coordinator: "المنسقة",
  doctor: "الطبيب",
  rangeHint: "حتى 6 أشهر",
};
type T = typeof AR;
const EN: T = {
  month: "Month",
  show: "Show",
  noData: "No figures for you in this period: no doctors were assigned to you in it yet.",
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
  pending: "Shown after the first fetch from the system",
  missing: { appts: "appointments", sales: "sales", plans: "treatment plans", newPatients: "new patients", wait: "waiting and visit times" },
  notYet: "Data not in yet for this month:",
  modeMonth: "Month",
  modeCompare: "Compare months",
  from: "From",
  to: "To",
  all: "All",
  print: "Print",
  printTitle: "Coordinators' performance",
  printed: "Printed",
  soFar: "to date",
  metric: "Item",
  change: "Change from the month before",
  changeNote: "The change between the last two months. The current month isn't over, so only its rates are compared.",
  points: "pts",
  noShowRate: "No-show rate",
  planCollection: "Plans collection rate",
  doctorsReached: "Doctors who reached target",
  compareDoctors: "Doctors month by month: target achievement and revenue",
  compareAll: "Coordinators month by month: target achievement and revenue",
  notWith: "Not in her assignments that month",
  total: "Total",
  coordinator: "Coordinator",
  doctor: "Doctor",
  rangeHint: "up to 6 months",
};

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 1000) / 10}%`);
const dmy = (d: string) => `⁦${d.split("-").reverse().join("-")}⁩`;
const monthName = (m: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));

export type CoordState = { mode: "month" | "compare"; month: string; c?: string; from: string; to: string };

const shiftMonth = (month: string, k: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + k, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * The dashboard's state from the address: one month (default the month before), or a comparison
 * (default the last two months and this one so far; at most 6 months).
 */
export function coordState(q: Record<string, string | undefined>): CoordState & { range: string[] } {
  const ok = (v?: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? "") ? v! : undefined);
  const now = riyadhDate().slice(0, 7);
  const month = ok(q.month) ?? shiftMonth(now, -1);
  let to = ok(q.to) ?? now;
  let from = ok(q.from) ?? shiftMonth(to, -2);
  if (from > to) [from, to] = [to, from];
  const range: string[] = [];
  for (let m = from; m <= to && range.length < 6; m = shiftMonth(m, 1)) range.push(m);
  return { mode: q.mode === "compare" ? "compare" : "month", month, c: q.c, from, to: range[range.length - 1], range };
}

/**
 * The coordinators' dashboard: one month (per coordinator, her doctors' appointments, sales against
 * target, treatment plans and new patients), or months side by side; printable (control panel and
 * the supervisor link).
 */
export function CoordinatorsView({
  view,
  compare,
  locale,
  months,
  base,
  fixed = {},
  state,
  single = false,
}: {
  view?: View;
  compare?: View[];
  locale: Locale;
  months: string[];
  base: string;
  /** Query parameters every link keeps (e.g. the control panel's tab). */
  fixed?: Record<string, string>;
  state: CoordState;
  /** One coordinator's own link: no list of coordinators, and "no data" instead of "set it up". */
  single?: boolean;
}) {
  const t = locale === "ar" ? AR : EN;
  const href = (q: Partial<CoordState>) => {
    const s = { ...state, ...q };
    const p = new URLSearchParams(fixed);
    if (s.mode === "compare") {
      p.set("mode", "compare");
      p.set("from", s.from);
      p.set("to", s.to);
    } else p.set("month", s.month);
    if (s.c) p.set("c", s.c);
    return `${base}?${p.toString()}`;
  };
  const views = state.mode === "compare" ? compare ?? [] : view ? [view] : [];
  // The coordinators of the shown months (the latest name of each).
  const list = new Map<string, string>();
  for (const v of views) for (const c of v.coordinators) list.set(c.id, c.name);
  const all = state.c === "all";
  const currentId = all ? "all" : list.has(state.c ?? "") ? state.c! : [...list.keys()][0];
  const monthOptions = [...new Set([...months, state.month])].sort().reverse();
  const missing = view && state.mode === "month" ? (Object.keys(view.has) as (keyof View["has"])[]).filter((k) => !view.has[k]) : [];
  const Hidden = () => (
    <>
      {Object.entries(fixed).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {currentId && <input type="hidden" name="c" value={currentId} />}
    </>
  );
  const period =
    state.mode === "compare" ? `${monthName(state.from, locale)} – ${monthName(state.to, locale)}` : monthName(state.month, locale);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex gap-1 rounded-xl bg-white p-1 shadow-card">
            {(["month", "compare"] as const).map((m) => (
              <Link
                key={m}
                href={href({ mode: m })}
                scroll={false}
                aria-current={state.mode === m ? "page" : undefined}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-bold ${state.mode === m ? "bg-primary-600 text-white" : "text-ink-700 hover:bg-ink-50"}`}
              >
                {m === "month" ? t.modeMonth : t.modeCompare}
              </Link>
            ))}
          </nav>
          {state.mode === "month" ? (
            <form method="get" className="flex items-center gap-2">
              <Hidden />
              <label htmlFor="coord-month" className="sr-only">
                {t.month}
              </label>
              <select id="coord-month" name="month" defaultValue={state.month} className="input !w-auto py-2 text-sm">
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {monthName(m, locale)}
                  </option>
                ))}
              </select>
              <button className="btn-outline py-2 text-sm">{t.show}</button>
            </form>
          ) : (
            <form method="get" className="flex flex-wrap items-center gap-2">
              <Hidden />
              <input type="hidden" name="mode" value="compare" />
              <label className="flex items-center gap-1.5 text-sm font-bold text-ink-700">
                {t.from}
                <select name="from" defaultValue={state.from} className="input !w-auto py-2 text-sm">
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {monthName(m, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-sm font-bold text-ink-700">
                {t.to}
                <select name="to" defaultValue={state.to} className="input !w-auto py-2 text-sm">
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {monthName(m, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn-outline py-2 text-sm">{t.show}</button>
              <span className="text-xs text-ink-500">{t.rangeHint}</span>
            </form>
          )}
        </div>
        {list.size > 0 && <PrintButton target="coord-print" label={t.print} />}
      </div>
      {missing.length > 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-900 ring-1 ring-amber-200 print:hidden">
          {t.notYet} {missing.map((k) => t.missing[k]).join("، ")} — {t.pending}
        </p>
      )}
      {!list.size ? (
        <p className="card px-4 py-8 text-center text-ink-500">{single ? t.noData : t.noCoordinators}</p>
      ) : (
        <>
          <nav className={`${single ? "hidden" : "flex"} max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card print:hidden`}>
            {[...list.entries(), ["all", t.all] as [string, string]].map(([id, name]) => (
              <Link
                key={id}
                href={href({ c: id })}
                scroll={false}
                aria-current={id === currentId ? "page" : undefined}
                className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold ${id === currentId ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-50"}`}
              >
                {name}
                {state.mode === "month" && id !== "all" && (
                  <span className="ms-1.5 text-xs font-semibold opacity-70">{view?.coordinators.find((c) => c.id === id)?.doctors.length ?? 0}</span>
                )}
              </Link>
            ))}
          </nav>
          <div id="coord-print" className="space-y-5">
            <div className="hidden items-center justify-between gap-4 rounded-xl bg-ink-950 px-5 py-3 text-white print:flex">
              <div>
                <p className="text-lg font-extrabold">
                  {t.printTitle}
                  {!all && ` — ${list.get(currentId) ?? ""}`}
                </p>
                <p className="text-xs text-sand-200">
                  {period} · {t.printed} {dmy(riyadhDate())}
                </p>
              </div>
              <Logo className="h-8 w-auto" />
            </div>
            {state.mode === "month" && view ? (
              all ? (
                view.coordinators.map((c, i) => (
                  <section key={c.id} className={`space-y-4 ${i ? "print:break-before-page" : ""}`}>
                    <h2 className="border-s-4 border-primary-500 ps-3 text-xl font-extrabold text-ink-950">{c.name}</h2>
                    <Coordinator c={c} t={t} locale={locale} month={view.month} />
                  </section>
                ))
              ) : (
                view.coordinators.filter((c) => c.id === currentId).map((c) => <Coordinator key={c.id} c={c} t={t} locale={locale} month={view.month} />)
              )
            ) : all ? (
              <CompareAll views={views} t={t} locale={locale} names={list} />
            ) : (
              <CompareOne views={views} id={currentId} t={t} locale={locale} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

const thisMonth = () => riyadhDate().slice(0, 7);
const monthHead = (m: string, t: T, locale: Locale) => (
  <>
    {monthName(m, locale)}
    {m === thisMonth() && <span className="block text-[10px] font-semibold opacity-75">{t.soFar}</span>}
  </>
);

type Totals = { revenue: number; target: number; achievement: number | null; reached: number; doctors: number; appts: number; noShow: number | null; plans: number; planValue: number; collection: number | null; newPatients: number };
function totalsOf(c: CoordinatorPerf | undefined): Totals | null {
  if (!c) return null;
  const appts = c.doctors.reduce((s, d) => s + d.appts.total, 0);
  const noShow = c.doctors.reduce((s, d) => s + d.appts.noShow, 0);
  const paid = c.doctors.reduce((s, d) => s + (d.plans?.paid ?? 0), 0);
  return {
    revenue: c.totals.revenue,
    target: c.totals.target,
    achievement: c.totals.achievement,
    reached: c.totals.reached,
    doctors: c.doctors.length,
    appts,
    noShow: appts ? noShow / appts : null,
    plans: c.totals.plans,
    planValue: c.totals.planValue,
    collection: c.totals.planValue ? paid / c.totals.planValue : null,
    newPatients: c.totals.newPatients,
  };
}

/** One doctor's month under a coordinator (assignments of the same doctor added up). */
function doctorMonth(c: CoordinatorPerf | undefined, doctorId: string) {
  const ds = c?.doctors.filter((d) => d.doctorId === doctorId) ?? [];
  if (!ds.length) return null;
  const revenue = ds.reduce((s, d) => s + d.sales.revenue, 0);
  const target = ds.reduce((s, d) => s + d.target, 0);
  return { revenue, target, achievement: ratio(revenue, target), appts: ds.reduce((s, d) => s + d.appts.total, 0) };
}
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const achClass = (v: number | null) => (v === null ? "text-ink-400" : v >= 1 ? "text-primary-700" : v < 0.6 ? "text-accent-800" : "text-ink-900");

function CompareOne({ views, id, t, locale }: { views: View[]; id: string; t: T; locale: Locale }) {
  const per = views.map((v) => ({ month: v.month, c: v.coordinators.find((c) => c.id === id) }));
  const totals = per.map((p) => totalsOf(p.c));
  const last = totals.length - 1;
  const lastPartial = per[last]?.month === thisMonth();
  type Row = { label: string; get: (x: Totals) => number | null; show: (v: number | null) => string; rate?: boolean };
  const rows: Row[] = [
    { label: t.revenue, get: (x) => x.revenue, show: (v) => (v === null ? "—" : n0(v)) },
    { label: t.target, get: (x) => x.target, show: (v) => (v === null ? "—" : n0(v)) },
    { label: t.achievement, get: (x) => x.achievement, show: pct, rate: true },
    { label: t.doctorsReached, get: (x) => x.reached, show: (v) => (v === null ? "—" : String(v)) },
    { label: t.appts, get: (x) => x.appts, show: (v) => (v === null ? "—" : n0(v)) },
    { label: t.noShowRate, get: (x) => x.noShow, show: pct, rate: true },
    { label: t.plans, get: (x) => x.plans, show: (v) => (v === null ? "—" : n0(v)) },
    { label: t.planValue, get: (x) => x.planValue, show: (v) => (v === null ? "—" : n0(v)) },
    { label: t.planCollection, get: (x) => x.collection, show: pct, rate: true },
    { label: t.newPatients, get: (x) => x.newPatients, show: (v) => (v === null ? "—" : n0(v)) },
  ];
  const change = (r: Row) => {
    if (last < 1) return "";
    const a = totals[last - 1] ? r.get(totals[last - 1]!) : null;
    const b = totals[last] ? r.get(totals[last]!) : null;
    if (a === null || b === null) return "—";
    if (r.rate) {
      const d = Math.round((b - a) * 1000) / 10;
      return `\u2066${d > 0 ? "+" : ""}${d}\u2069 ${t.points}`;
    }
    if (lastPartial || !a) return "—";
    const d = Math.round(((b - a) / a) * 1000) / 10;
    return `\u2066${d > 0 ? "+" : ""}${d}%\u2069`;
  };
  // Doctors who were hers in any of these months, in the order of the latest month.
  const doctors = new Map<string, string>();
  for (const p of [...per].reverse()) for (const d of p.c?.doctors ?? []) if (!doctors.has(d.doctorId)) doctors.set(d.doctorId, d.name);
  return (
    <div className="space-y-5">
      <section className="card min-w-0 p-5 print:break-inside-avoid">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[36rem] text-sm print:min-w-0">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                <th className="px-2 py-2 text-start first:rounded-s-lg">{t.metric}</th>
                {per.map((p) => (
                  <th key={p.month} className="px-2 py-2 text-start">
                    {monthHead(p.month, t, locale)}
                  </th>
                ))}
                {last > 0 && <th className="rounded-e-lg px-2 py-2 text-start">{t.change}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {rows.map((r) => (
                <tr key={r.label} className="odd:bg-sand-50/60">
                  <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-800">{r.label}</td>
                  {totals.map((x, i) => {
                    const v = x ? r.get(x) : null;
                    return (
                      <td key={i} className={`px-2 py-2 tabular-nums ${r.label === t.achievement ? `font-bold ${achClass(v)}` : ""}`}>
                        {x ? r.show(v) : "—"}
                      </td>
                    );
                  })}
                  {last > 0 && (
                    <td className="whitespace-nowrap px-2 py-2 text-xs font-bold tabular-nums text-ink-600">
                      {change(r)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {last > 0 && <p className="mt-2 text-xs text-ink-500">{t.changeNote}</p>}
      </section>

      <section className="card p-5 print:break-inside-avoid">
        <p className="mb-3 text-xs font-bold text-ink-600">{t.achievement}</p>
        <ul className="space-y-1.5">
          {totals.map((x, i) => {
            const v = x?.achievement ?? 0;
            const color = v >= 1 ? "bg-primary-500" : v >= 0.6 ? "bg-ink-900" : "bg-accent-300";
            return (
              <li key={per[i].month} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_4rem] items-center gap-2 text-sm">
                <span className="truncate font-semibold text-ink-800">{monthName(per[i].month, locale)}</span>
                <span className="h-3 overflow-hidden rounded-full bg-ink-100">
                  <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.min(v, 1) * 100}%` }} />
                </span>
                <span dir="ltr" className={`text-end font-bold tabular-nums ${achClass(x?.achievement ?? null)}`}>
                  {x ? pct(x.achievement) : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card min-w-0 p-5">
        <h3 className="font-extrabold text-ink-950">{t.compareDoctors}</h3>
        <div className="mt-3 overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[36rem] text-sm print:min-w-0">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                <th className="px-2 py-2 text-start first:rounded-s-lg">{t.doctor}</th>
                {per.map((p) => (
                  <th key={p.month} className="px-2 py-2 text-start last:rounded-e-lg">
                    {monthHead(p.month, t, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {[...doctors.entries()].map(([doctorId, name]) => (
                <tr key={doctorId} className="odd:bg-sand-50/60 print:break-inside-avoid">
                  <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-900">{name}</td>
                  {per.map((p) => {
                    const m = doctorMonth(p.c, doctorId);
                    return (
                      <td key={p.month} className="px-2 py-1.5 tabular-nums" title={m ? undefined : t.notWith}>
                        {m ? (
                          <>
                            <span className={`block font-bold ${achClass(m.achievement)}`}>{pct(m.achievement)}</span>
                            <span className="block text-[11px] text-ink-500">
                              {n0(m.revenue)} · {n0(m.appts)} {locale === "ar" ? "موعد" : "appts"}
                            </span>
                          </>
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-500">{t.caption}</p>
      </section>
    </div>
  );
}

function CompareAll({ views, t, locale, names }: { views: View[]; t: T; locale: Locale; names: Map<string, string> }) {
  const sum = views.map((v) => {
    const revenue = v.coordinators.reduce((s, c) => s + c.totals.revenue, 0);
    const target = v.coordinators.reduce((s, c) => s + c.totals.target, 0);
    return { revenue, target, achievement: ratio(revenue, target), appts: v.coordinators.reduce((s, c) => s + c.totals.appts, 0) };
  });
  const cell = (x: { revenue: number; achievement: number | null; appts: number } | null) =>
    x ? (
      <>
        <span className={`block font-bold ${achClass(x.achievement)}`}>{pct(x.achievement)}</span>
        <span className="block text-[11px] text-ink-500">
          {n0(x.revenue)} · {n0(x.appts)} {locale === "ar" ? "موعد" : "appts"}
        </span>
      </>
    ) : (
      <span className="text-ink-300">—</span>
    );
  return (
    <section className="card min-w-0 p-5">
      <h3 className="font-extrabold text-ink-950">{t.compareAll}</h3>
      <div className="mt-3 overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[36rem] text-sm print:min-w-0">
          <thead>
            <tr className="bg-ink-950 text-xs text-white">
              <th className="px-2 py-2 text-start first:rounded-s-lg">{t.coordinator}</th>
              {views.map((v) => (
                <th key={v.month} className="px-2 py-2 text-start last:rounded-e-lg">
                  {monthHead(v.month, t, locale)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-50">
            {[...names.entries()].map(([id, name]) => (
              <tr key={id} className="odd:bg-sand-50/60">
                <td className="whitespace-nowrap px-2 py-2 font-bold text-ink-900">{name}</td>
                {views.map((v) => {
                  const c = v.coordinators.find((x) => x.id === id);
                  return (
                    <td key={v.month} className="px-2 py-1.5 tabular-nums">
                      {cell(c ? { revenue: c.totals.revenue, achievement: c.totals.achievement, appts: c.totals.appts } : null)}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="border-t-2 border-ink-200 bg-ink-50">
              <td className="px-2 py-2 font-extrabold text-ink-950">{t.total}</td>
              {sum.map((x, i) => (
                <td key={views[i].month} className="px-2 py-1.5 tabular-nums">
                  {cell(x)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-500">{t.caption}</p>
    </section>
  );
}

function Coordinator({ c, t, locale, month }: { c: CoordinatorPerf; t: T; locale: Locale; month: string }) {
  const k = c.totals;
  const warnAch = (v: number | null) => v !== null && v < 0.6;
  const noShowRate = (d: DoctorPerf) => (d.appts.total ? d.appts.noShow / d.appts.total : null);
  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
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
        <div className="mt-3 overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[44rem] text-sm print:min-w-0 print:text-xs">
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
    <details className="card overflow-hidden print:break-inside-avoid">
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
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 print:grid-cols-4">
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
        <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2">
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
