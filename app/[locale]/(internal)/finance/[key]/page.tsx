import { ActiveTabIntoView } from "@/components/finance/ActiveTabIntoView";
import { Suspense } from "react";
import { TabSkeleton } from "@/components/finance/TabSkeleton";
import { loadAcctTab, loadCommissionsView, loadDashboard, loadOps, loadPnl } from "@/lib/financeCache";
import { DoctorsView } from "@/components/finance/DoctorsView";
import { prevMonth, readMonths } from "@/lib/commissions";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { FINANCE_BRANCHES, SHARE_TABS, readFinanceSettings, readFinanceStatus, sameKey, type FinanceBranch, type ShareCopy } from "@/lib/finance";
import { addDays, riyadhDate } from "@/lib/financeMetrics";
import { financeText } from "@/lib/financeText";
import Link from "next/link";
import { FinanceView } from "@/components/finance/FinanceView";
import { IncomeStatementView } from "@/components/finance/IncomeStatementView";
import { AcctView } from "@/components/finance/AcctView";
import { ACCT_TABS, ACCT_TAB_NAMES } from "@/lib/acctLoad";
import type { AcctBasis, AcctBranch } from "@/lib/acct";
import { Logo } from "@/components/Logo";
import { OpsView } from "@/components/finance/OpsView";
import { OPS_TABS, OPS_TAB_NAMES, readOpsSettings, type OpsTab } from "@/lib/opsData";
import type { BranchFilter } from "@/lib/opsMetrics";

const isOpsTab = (k: string): k is OpsTab => (OPS_TABS as readonly string[]).includes(k);

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  return {
    title: params.locale === "en" ? "Dentera — Performance" : "Dentera — الأداء المالي والتشغيلي",
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

/**
 * The financial dashboard through its private view link (created in Control
 * Panel → الأداء المالي → الإعدادات): read-only, no settings, patients' file
 * numbers hidden. A wrong or revoked key gets a plain 404.
 */
export default async function FinanceSharePage({
  params,
  searchParams,
}: {
  params: { locale: string; key: string };
  searchParams: Record<string, string | undefined>;
}) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const settings = await readFinanceSettings();
  // Two copies: management's, and Al-Maghrabi management's (no doctors' commission rates).
  const copy: ShareCopy | null = sameKey(settings.shareKey, params.key) ? "management" : sameKey(settings.maghrabiKey, params.key) ? "maghrabi" : null;
  if (!copy) notFound();
  const hidden = new Set<string>(settings.hiddenTabs[copy] ?? []);

  const t = financeText(locale);
  const base = localePath(locale, `/finance/${params.key}`);
  // The same tabs as Control Panel → الأداء المالي, read-only (no settings), less the ones this copy hides.
  const ALL_TABS = ["dashboard", "income", ...ACCT_TABS, ...OPS_TABS, "doctors"] as const satisfies readonly (typeof SHARE_TABS)[number][];
  const TABS = ALL_TABS.filter((k) => !hidden.has(k));
  if (!TABS.length) notFound();
  const tab = TABS.find((k) => k === searchParams.tab) ?? TABS[0];
  const groups = [
    { key: "finance", name: locale === "ar" ? "الأداء المالي" : "Financial performance", tabs: TABS.filter((k) => !isOpsTab(k)) },
    { key: "operations", name: locale === "ar" ? "الأداء التشغيلي" : "Operating performance", tabs: TABS.filter((k) => isOpsTab(k)) },
    { key: "doctors", name: locale === "ar" ? "الأطباء" : "Doctors", tabs: TABS.filter((k) => k === "doctors") },
  ].filter((g) => g.tabs.length > 0);
  const activeGroup = tab === "doctors" ? "doctors" : isOpsTab(tab) ? "operations" : "finance";
  // The doctors' own tab shows every per-doctor table: the operating tabs then don't repeat them.
  const doctorsTab = (TABS as readonly string[]).includes("doctors");
  const tabName = (k: (typeof ALL_TABS)[number]) =>
    k === "dashboard"
      ? t.tabDashboard
      : k === "income"
        ? locale === "ar"
          ? "قائمة الدخل"
          : "Income statement"
        : k === "doctors"
          ? locale === "ar"
            ? "النسب وأداء الأطباء"
            : "Commissions and performance"
          : isOpsTab(k)
          ? OPS_TAB_NAMES[locale === "ar" ? "ar" : "en"][k]
          : ACCT_TAB_NAMES[locale === "ar" ? "ar" : "en"][k];
  const upTo = addDays(riyadhDate(), -1);
  const acctBranch: AcctBranch = searchParams.branch === "abha" || searchParams.branch === "khamis" ? searchParams.branch : "all";
  const href = (defaultBasis: AcctBasis) => (q: { branch?: AcctBranch; basis?: AcctBasis }) => {
    const p = new URLSearchParams({ tab });
    const b = q.branch ?? acctBranch;
    const s = q.basis ?? ((searchParams.basis as AcctBasis) || defaultBasis);
    if (b !== "all") p.set("branch", b);
    if (s !== defaultBasis) p.set("basis", s);
    return `${base}?${p.toString()}`;
  };

  return (
    <main className="container-x py-8">
      <header className="mb-6 flex flex-wrap items-center gap-4">
        <Logo className="h-9 w-auto" />
        <div className="flex-1">
          {/* Neutral: the two main tabs below name the financial and operating parts. */}
          <h1 className="text-2xl font-extrabold text-ink-950">{locale === "ar" ? "أداء العيادة" : "Clinic performance"}</h1>
          <p className="text-sm text-ink-500">{locale === "ar" ? "دنتيرا — أبها وخميس مشيط" : "Dentera — Abha and Khamis Mushait"}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink-700 shadow-card">
          <Eye className="h-4 w-4" />
          {t.readOnly}
        </span>
      </header>
      {/* Two main tabs (financial / operating), each with its sub-tabs; a group with no visible sub-tab is left out. */}
      <nav className="mb-3 flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card" aria-label={locale === "ar" ? "الأقسام الرئيسية" : "Main sections"}>
        {groups.map((g) => (
          <Link
            key={g.key}
            href={g.tabs[0] === TABS[0] ? base : `${base}?tab=${g.tabs[0]}`}
            aria-current={g.key === activeGroup ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-5 py-2.5 text-sm font-extrabold ${g.key === activeGroup ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-50"}`}
          >
            {g.name}
          </Link>
        ))}
      </nav>
      <nav className="mb-6 flex max-w-full gap-1 overflow-x-auto px-1" aria-label={groups.find((g) => g.key === activeGroup)?.name}>
        {(groups.find((g) => g.key === activeGroup)?.tabs ?? []).map((k) => (
          <Link
            key={k}
            href={k === TABS[0] ? base : `${base}?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold ring-1 ${tab === k ? "bg-primary-50 text-primary-900 ring-primary-300" : "bg-white text-ink-700 ring-ink-100 hover:bg-ink-50"}`}
          >
            {tabName(k)}
          </Link>
        ))}
      </nav>
      <ActiveTabIntoView deps={tab} />
      {/* The tab bars show at once; the figures stream in (a skeleton until then). */}
      <Suspense key={JSON.stringify([tab, searchParams])} fallback={<TabSkeleton label={locale === "ar" ? "جارٍ تحميل الأرقام…" : "Loading the figures…"} />}>
        <TabBody tab={tab} copy={copy} locale={locale} searchParams={searchParams} base={base} upTo={upTo} acctBranch={acctBranch} href={href} doctorsTab={doctorsTab} />
      </Suspense>
    </main>
  );
}

/** A tab's figures (streamed below the tab bars). */
async function TabBody({
  tab,
  copy,
  locale,
  searchParams,
  base,
  upTo,
  acctBranch,
  href,
  doctorsTab,
}: {
  tab: (typeof SHARE_TABS)[number];
  copy: ShareCopy;
  locale: Locale;
  searchParams: Record<string, string | undefined>;
  base: string;
  upTo: string;
  acctBranch: AcctBranch;
  href: (defaultBasis: AcctBasis) => (q: { branch?: AcctBranch; basis?: AcctBasis }) => string;
  doctorsTab: boolean;
}) {
  // «آخر تحديث» only: the update button is the Control Panel's, never a share link's.
  const [status, ops] = await Promise.all([readFinanceStatus(), readOpsSettings()]);
  const lastUpdate = status.lastSuccessAt;
  let body;
  if (tab === "doctors") {
    // Commissions (both copies, rates included: the clinic's choice) and every per-doctor table.
    const months = await readMonths();
    const fallback = months.filter((m) => m <= upTo.slice(0, 7)).at(-1) ?? prevMonth(upTo.slice(0, 7));
    const month = /^\d{4}-\d{2}$/.test(searchParams.month ?? "") ? searchParams.month! : fallback;
    const branch = searchParams.branch === "abha" || searchParams.branch === "khamis" ? searchParams.branch : "all";
    const docHref = (q: { month?: string; branch?: "all" | "abha" | "khamis" }) => {
      const p = new URLSearchParams({ tab });
      const m = q.month ?? month;
      const b = q.branch ?? branch;
      if (m !== fallback) p.set("month", m);
      if (b !== "all") p.set("branch", b);
      return `${base}?${p.toString()}`;
    };
    const [view, opsData] = await Promise.all([loadCommissionsView(month, branch), loadOps({ month, branch, doctorLevel: true, locale, upTo })]);
    body = <DoctorsView view={view} ops={opsData} locale={locale} branch={branch} months={months} href={docHref} lastUpdate={lastUpdate} />;
  } else if (isOpsTab(tab)) {
    // The operating tabs: doctor level in the management copy, and in Al-Maghrabi's only when allowed (built on the server);
    // never when the «الأطباء» tab shows them.
    const doctorLevel = !doctorsTab && (copy === "management" || ops.maghrabiDoctorLevel);
    const month = /^\d{4}-\d{2}$/.test(searchParams.month ?? "") ? searchParams.month! : upTo.slice(0, 7);
    const opsBranch: BranchFilter = searchParams.branch === "abha" || searchParams.branch === "khamis" ? searchParams.branch : "all";
    const opsHref = (q: { month?: string; branch?: BranchFilter }) => {
      const p = new URLSearchParams({ tab });
      const m = q.month ?? month;
      const b = q.branch ?? opsBranch;
      if (m !== upTo.slice(0, 7)) p.set("month", m);
      if (b !== "all") p.set("branch", b);
      return `${base}?${p.toString()}`;
    };
    body = <OpsView data={await loadOps({ month, branch: opsBranch, doctorLevel, locale, upTo })} tab={tab} locale={locale} href={opsHref} lastUpdate={lastUpdate} />;
  } else if (tab === "income") {
    const basis: AcctBasis = searchParams.basis === "posted" ? "posted" : "all";
    body = <IncomeStatementView pnl={await loadPnl(upTo.slice(0, 4), acctBranch, basis, upTo)} locale={locale} href={href("all")} showRates={copy === "management"} lastUpdate={lastUpdate} />;
  } else if (tab !== "dashboard") {
    const basis: AcctBasis = searchParams.basis === "posted" ? "posted" : "all";
    body = <AcctView view={await loadAcctTab(tab, acctBranch, basis, upTo, locale === "ar" ? "ar" : "en")} locale={locale} branch={acctBranch} basis={basis} href={href("all")} lastUpdate={lastUpdate} />;
  } else {
    const text = searchParams.date;
    const date = text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : upTo;
    const branch = FINANCE_BRANCHES.includes(searchParams.branch as FinanceBranch) ? (searchParams.branch as FinanceBranch) : "";
    const { dashboard, status } = await loadDashboard(date, branch ? [branch] : FINANCE_BRANCHES, locale);
    body = <FinanceView dashboard={dashboard} status={status} locale={locale} branch={branch} demo={false} formAction={base} shared />;
  }

  return body;
}
