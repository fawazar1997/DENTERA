import Link from "next/link";
import { headers } from "next/headers";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileSpreadsheet, Link2, Plus, Upload } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/adminSession";
import { riyadhDate } from "@/lib/financeMetrics";
import { ActiveTabIntoView } from "@/components/finance/ActiveTabIntoView";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { CopyField } from "@/components/admin/CopyField";
import { Breakdown } from "@/components/commissions/Breakdown";
import { commissionText, dmy, money, monthName, type CommissionText } from "@/lib/commissionText";
import { isMonth, manualOf, monthLines, prevMonth, readMonth, readRules, unlinkedNames, type CommDoctor, type CommLine, type CommMonth, type CommRules } from "@/lib/commissions";
import {
  approveMonthAction,
  deleteDoctorAction,
  doctorLinkAction,
  linkNameAction,
  markPaidAction,
  saveCommSettingsAction,
  saveDoctorAction,
  saveManualAction,
  seenReportNames,
  unapproveMonthAction,
  unmarkPaidAction,
  uploadManualAction,
  uploadReportAction,
  uploadRulesAction,
} from "@/lib/commissionActions";

export const dynamic = "force-dynamic";

type Search = Record<string, string | undefined>;

/** Control Panel → نسب الأطباء: the month (figures, manual items, approval, payment), the rules, the doctors' links. */
export default async function CommissionsPage({ params, searchParams }: { params: { locale: string }; searchParams: Search }) {
  await requireAdminPage(params.locale, "/commissions");
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const t = commissionText(locale);
  const base = localePath(locale, "/admin/commissions");
  const tab = searchParams.tab === "rules" || searchParams.tab === "links" ? searchParams.tab : "month";
  // Default: last month (this month's report is still growing).
  const month = isMonth(searchParams.month) ? searchParams.month : prevMonth(riyadhDate().slice(0, 7));
  const rules = await readRules();
  const tabs = [
    { key: "month", name: t.tabMonth },
    { key: "rules", name: t.tabRules },
    { key: "links", name: t.tabLinks },
  ];
  const notice = searchParams.saved ? t.savedNotes[searchParams.saved] : null;
  const error = searchParams.error ? t.errors[searchParams.error] ?? t.errors.format : null;

  return (
    <div className="container-x py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-ink-950">{t.title}</h1>
          <p className="mt-1 max-w-3xl text-ink-500">{t.subtitle}</p>
        </div>
        <nav className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card">
          {tabs.map((k) => (
            <Link
              key={k.key}
              href={k.key === "month" ? `${base}?month=${month}` : `${base}?tab=${k.key}`}
              aria-current={tab === k.key ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold ${tab === k.key ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-50"}`}
            >
              {k.name}
            </Link>
          ))}
        </nav>
      </div>
      <ActiveTabIntoView deps={tab} />
      {notice && (
        <p role="status" className="mt-5 flex items-center gap-2 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          {notice}
          {searchParams.saved === "rules" && ` (+${searchParams.added ?? 0} / ${searchParams.updated ?? 0})`}
          {(searchParams.saved === "manualfile" || searchParams.saved === "paid") && ` (${searchParams.n ?? 0})`}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-5 flex items-center gap-2 rounded-lg bg-accent-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          {error}
        </p>
      )}
      <div className="mt-6">
        {tab === "month" ? (
          <MonthTab month={month} rules={rules} t={t} locale={locale} open={searchParams.open} />
        ) : tab === "rules" ? (
          <RulesTab rules={rules} t={t} locale={locale} edit={searchParams.edit} />
        ) : (
          <LinksTab rules={rules} t={t} locale={locale} />
        )}
      </div>
    </div>
  );
}

const Hidden = ({ locale, month }: { locale: string; month?: string }) => (
  <>
    <input type="hidden" name="locale" value={locale} />
    {month && <input type="hidden" name="month" value={month} />}
  </>
);

function Card({ title, icon, children, className = "" }: { title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card min-w-0 p-5 sm:p-6 ${className}`}>
      <h2 className="flex items-center gap-2 font-bold text-ink-900">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

// --- The month ---

async function MonthTab({ month, rules, t, locale, open }: { month: string; rules: CommRules; t: CommissionText; locale: Locale; open?: string }) {
  const [data, before] = await Promise.all([readMonth(month), readMonth(prevMonth(month))]);
  const lines = monthLines(data, rules);
  const prevNet = new Map(monthLines(before, rules).map((l) => [l.doctorId, l.net]));
  const flagsOf = (l: CommLine) => {
    const flags: string[] = [];
    if (l.noIncome) flags.push(t.flagNoIncome);
    if (l.net < 0) flags.push(t.flagNegative);
    const p = prevNet.get(l.doctorId);
    if (!l.noIncome && before.income && p && Math.abs(l.net - p) / Math.abs(p) > 0.3) flags.push(t.flagChange);
    return flags;
  };
  const flagged = lines.filter((l) => flagsOf(l).length);
  const unlinked = unlinkedNames(data, rules);
  const total = (k: "netRevenue" | "rateAmount" | "net") => lines.reduce((s, l) => s + l[k], 0);
  const paidTotal = Object.values(data.payments).reduce((s, p) => s + p.amount, 0);
  const doctorsById = new Map(rules.doctors.map((d) => [d.id, d]));
  const source = (s?: { source: string; at: string }) => (s ? `${s.source === "robot" ? t.fromRobot : t.fromUpload} — ${dmy(s.at)}` : t.noData);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <form className="flex items-center gap-2">
          <label className="text-sm font-bold text-ink-700" htmlFor="month">
            {t.month}
          </label>
          <input id="month" type="month" name="month" defaultValue={month} className="input !w-auto" />
          <button className="btn-outline">{t.show}</button>
        </form>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${data.approved ? "bg-primary-100 text-primary-900" : "bg-sand-100 text-ink-700"}`}>
          {monthName(month, locale)} — {data.approved ? `${t.approved} ${dmy(data.approved.at)}` : t.draft}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.sources} icon={<FileSpreadsheet className="h-5 w-5 text-primary-600" />}>
          <p className="mt-1 text-xs text-ink-500">{t.uploadReportHint}</p>
          {(["income", "materials"] as const).map((kind) => (
            <div key={kind} className="mt-4 rounded-lg bg-ink-50 p-3">
              <p className="text-sm font-bold text-ink-800">{kind === "income" ? t.income : t.materials}</p>
              <p className={`text-xs ${data[kind] ? "text-primary-800" : "text-ink-500"}`}>{source(data[kind])}</p>
              {!data.approved && (
                <form action={uploadReportAction} className="mt-2 flex flex-wrap items-center gap-2">
                  <Hidden locale={locale} month={month} />
                  <input type="hidden" name="kind" value={kind} />
                  <input type="file" name="file" required accept=".xlsx,.xls,.csv" className="input min-w-0 max-w-xs flex-1 text-xs" />
                  <SubmitButton label={t.upload} savedLabel={t.saved} className="btn-outline" />
                </form>
              )}
            </div>
          ))}
        </Card>
        <Card title={t.manualTitle} icon={<Upload className="h-5 w-5 text-primary-600" />}>
          <p className="mt-1 text-sm text-ink-500">{t.manualHint}</p>
          <a href={`/api/admin/commissions/manual?month=${month}`} download className="btn-outline mt-4 inline-flex">
            <Download className="h-4 w-4" />
            {t.manualTemplate}
          </a>
          {!data.approved && (
            <form action={uploadManualAction} className="mt-3 flex flex-wrap items-center gap-2">
              <Hidden locale={locale} month={month} />
              <input type="file" name="file" required accept=".xlsx" className="input min-w-0 max-w-xs flex-1 text-xs" />
              <SubmitButton label={t.upload} savedLabel={t.saved} className="btn-primary" />
            </form>
          )}
        </Card>
      </div>

      {unlinked.length > 0 && !data.approved && (
        <Card title={t.unlinked} icon={<AlertTriangle className="h-5 w-5 text-accent-700" />}>
          <p className="mt-1 text-sm text-ink-500">{t.unlinkedHint}</p>
          <ul className="mt-3 space-y-2">
            {unlinked.map((name) => (
              <li key={name}>
                <form action={linkNameAction} className="flex flex-wrap items-center gap-2 rounded-lg bg-ink-50 px-3 py-2">
                  <Hidden locale={locale} month={month} />
                  <input type="hidden" name="name" value={name} />
                  <span dir="auto" className="min-w-0 flex-1 text-sm font-semibold text-ink-800">
                    {name}
                  </span>
                  <select name="id" required className="input !w-auto max-w-[14rem] text-sm" defaultValue="">
                    <option value="" disabled>
                      {t.chooseDoctor}
                    </option>
                    {rules.doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn-outline">{t.link}</button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-ink-900">
            {t.totals} — {monthName(month, locale)}
          </h2>
          <div className="flex flex-wrap gap-2">
            {data.approved ? (
              <>
                <form action={markPaidAction} className="flex flex-wrap items-center gap-2">
                  <Hidden locale={locale} month={month} />
                  <input type="date" name="paidOn" defaultValue={riyadhDate()} className="input !w-auto text-sm" aria-label={t.paidOn} />
                  <ConfirmSubmit label={t.markAllPaid} confirmText={`${t.markAllPaid}?`} className="btn-primary" />
                </form>
                <form action={unapproveMonthAction}>
                  <Hidden locale={locale} month={month} />
                  <ConfirmSubmit label={t.unapprove} confirmText={t.unapproveConfirm} />
                </form>
              </>
            ) : (
              <form action={approveMonthAction}>
                <Hidden locale={locale} month={month} />
                <ConfirmSubmit
                  label={t.approve}
                  confirmText={`${t.approveConfirm}${flagged.length ? `\n\n${t.approveFlagged}\n${flagged.map((l) => `• ${l.name}: ${flagsOf(l).join("، ")}`).join("\n")}` : ""}`}
                  className="btn-primary"
                />
              </form>
            )}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            { label: t.netRevenue, value: total("netRevenue") },
            { label: t.rateAmount, value: total("rateAmount") },
            { label: t.net, value: total("net") },
            { label: t.paid, value: paidTotal },
          ].map((k) => (
            <div key={k.label} className="rounded-lg bg-ink-50 px-3 py-2.5">
              <dt className="text-xs text-ink-500">{k.label}</dt>
              <dd dir="ltr" className="text-end text-lg font-extrabold tabular-nums text-ink-950">
                {money(k.value)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {lines.length === 0 ? (
        <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-ink-500">{t.noDoctors}</p>
      ) : (
        <div className="space-y-2">
          {lines
            .slice()
            .sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name, "ar"))
            .map((line) => (
              <DoctorMonth
                key={line.doctorId}
                line={line}
                doctor={doctorsById.get(line.doctorId)}
                data={data}
                rules={rules}
                flags={flagsOf(line)}
                t={t}
                locale={locale}
                open={open === line.doctorId}
              />
            ))}
        </div>
      )}
    </div>
  );
}

function DoctorMonth({
  line,
  doctor,
  data,
  rules,
  flags,
  t,
  locale,
  open,
}: {
  line: CommLine;
  doctor?: CommDoctor;
  data: CommMonth;
  rules: CommRules;
  flags: string[];
  t: CommissionText;
  locale: Locale;
  open: boolean;
}) {
  const paid = data.payments[line.doctorId];
  const status = paid ? `${t.paid} ${dmy(paid.paidOn)}` : !data.approved ? t.draft : line.net > 0 ? t.due : t.nothingDue;
  return (
    <details id={`d-${line.doctorId}`} open={open} className="group card overflow-hidden">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-ink-50/60">
        <span className="min-w-0 flex-1 font-bold text-ink-950">
          {line.name}
          <span className="ms-2 text-xs font-normal text-ink-500">
            {line.branch === "khamis" ? t.khamis : t.abha} · {Math.round(line.rate * 1000) / 10}%
          </span>
        </span>
        {flags.map((f) => (
          <span key={f} className="rounded-full bg-accent-100 px-2 py-0.5 text-[11px] font-bold text-ink-900">
            {f}
          </span>
        ))}
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${paid ? "bg-primary-100 text-primary-900" : "bg-ink-100 text-ink-700"}`}>{status}</span>
        <span dir="ltr" className={`w-28 text-end font-extrabold tabular-nums ${line.net < 0 ? "text-accent-800" : "text-ink-950"}`}>
          {line.net < 0 ? "−" : ""}
          {money(Math.abs(line.net))}
        </span>
      </summary>
      <div className="grid gap-5 border-t border-ink-100 px-4 py-4 lg:grid-cols-2">
        <div className="min-w-0">
          <Breakdown line={line} t={t} />
          {data.approved && line.net > 0 && (
            <div className="mt-3">
              {paid ? (
                <form action={unmarkPaidAction} className="flex flex-wrap items-center gap-2 text-sm">
                  <Hidden locale={locale} month={data.month} />
                  <input type="hidden" name="id" value={line.doctorId} />
                  <span className="font-bold text-primary-900">
                    {t.paid} {dmy(paid.paidOn)}
                    {paid.ref ? ` — ${paid.ref}` : ""}
                  </span>
                  <ConfirmSubmit label={t.unmarkPaid} confirmText={`${t.unmarkPaid}?`} className="text-xs font-bold text-ink-500 underline" />
                </form>
              ) : (
                <form action={markPaidAction} className="flex flex-wrap items-center gap-2">
                  <Hidden locale={locale} month={data.month} />
                  <input type="hidden" name="id" value={line.doctorId} />
                  <input type="date" name="paidOn" defaultValue={riyadhDate()} className="input !w-auto text-sm" aria-label={t.paidOn} />
                  <input name="ref" placeholder={t.ref} className="input !w-40 text-sm" />
                  <SubmitButton label={t.markPaid} savedLabel={t.saved} />
                </form>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0">
          {data.approved || !doctor ? (
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-500">{t.lockedHint}</p>
          ) : (
            <ManualForm doctor={doctor} data={data} rules={rules} t={t} locale={locale} />
          )}
        </div>
      </div>
    </details>
  );
}

function ManualForm({ doctor, data, rules, t, locale }: { doctor: CommDoctor; data: CommMonth; rules: CommRules; t: CommissionText; locale: Locale }) {
  const m = manualOf(data, doctor);
  const withNames = (saved: { name: string; amount: number }[], usual: string[], blanks: number) => {
    const rows = saved.map((x) => ({ name: x.name, amount: String(x.amount) }));
    for (const name of usual) if (!rows.some((r) => r.name === name)) rows.push({ name, amount: "" });
    for (let i = 0; i < blanks; i++) rows.push({ name: "", amount: "" });
    return rows;
  };
  const Rows = ({ prefix, title, rows }: { prefix: string; title: string; rows: { name: string; amount: string }[] }) => (
    <fieldset className="min-w-0">
      <legend className="text-xs font-bold text-ink-600">{title}</legend>
      <div className="mt-1 space-y-1.5">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
            <input name={`${prefix}-name-${i}`} defaultValue={r.name} placeholder={t.itemName} className="input py-1.5 text-sm" />
            <input name={`${prefix}-amt-${i}`} defaultValue={r.amount} placeholder={t.amount} inputMode="decimal" dir="ltr" className="input py-1.5 text-sm" />
          </div>
        ))}
      </div>
    </fieldset>
  );
  return (
    <form action={saveManualAction} className="space-y-4">
      <Hidden locale={locale} month={data.month} />
      <input type="hidden" name="id" value={doctor.id} />
      <p className="text-sm font-bold text-ink-900">{t.edit}</p>
      <Rows prefix="lab" title={t.labs} rows={withNames(m.labs, doctor.labs, 2)} />
      {(doctor.preItems.length > 0 || m.preItems.length > 0 || doctor.fee > 0) && <Rows prefix="pre" title={t.preItems} rows={withNames(m.preItems, doctor.preItems, 1)} />}
      {doctor.implantsBeforeRate && (
        <fieldset>
          <legend className="text-xs font-bold text-ink-600">
            {t.implants} ({t.count})
          </legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {rules.settings.implants.map((imp) => (
              <label key={imp.name} className="text-xs text-ink-600">
                {imp.name}
                <input name={`imp-${imp.name}`} defaultValue={m.implants[imp.name] ?? ""} inputMode="numeric" dir="ltr" className="input mt-0.5 py-1.5 text-sm" />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Rows prefix="fix" title={t.fixed} rows={withNames(m.fixed ?? [], [], 1)} />
      <label className="block text-xs font-bold text-ink-600">
        {t.note}
        <input name="note" defaultValue={m.note ?? ""} className="input mt-1 text-sm font-normal" />
      </label>
      <SubmitButton label={t.save} savedLabel={t.saved} />
    </form>
  );
}

// --- Rules ---

async function RulesTab({ rules, t, locale, edit }: { rules: CommRules; t: CommissionText; locale: Locale; edit?: string }) {
  const names = await seenReportNames();
  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.rulesUpload} icon={<FileSpreadsheet className="h-5 w-5 text-primary-600" />}>
          <p className="mt-1 text-sm text-ink-500">{t.rulesUploadHint}</p>
          <form action={uploadRulesAction} className="mt-4 flex flex-wrap items-center gap-2">
            <Hidden locale={locale} />
            <input type="file" name="file" required accept=".xlsx" className="input min-w-0 max-w-xs flex-1 text-xs" />
            <SubmitButton label={t.upload} savedLabel={t.saved} />
          </form>
        </Card>
        <Card title={t.settings}>
          <form action={saveCommSettingsAction} className="mt-3 space-y-3">
            <Hidden locale={locale} />
            <label className="block text-sm font-semibold text-ink-700">
              {t.materialsShare}
              <input name="materialsShare" defaultValue={Math.round(rules.settings.materialsShare * 1000) / 10} inputMode="decimal" dir="ltr" className="input mt-1 !w-32" />
            </label>
            <label className="block text-sm font-semibold text-ink-700">
              {t.implantPrices}
              <textarea
                name="implants"
                rows={3}
                dir="ltr"
                defaultValue={rules.settings.implants.map((i) => `${i.name} ${i.amount}`).join("\n")}
                className="input mt-1 font-mono text-sm"
              />
            </label>
            <SubmitButton label={t.save} savedLabel={t.saved} />
          </form>
        </Card>
      </div>

      <details className="card p-5" open={edit === "new"}>
        <summary className="flex cursor-pointer list-none items-center gap-2 font-bold text-primary-800">
          <Plus className="h-4 w-4" />
          {t.addDoctor}
        </summary>
        <DoctorForm t={t} locale={locale} names={names} />
      </details>

      {rules.doctors.length === 0 ? (
        <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-ink-500">{t.noDoctors}</p>
      ) : (
        <div className="space-y-2">
          {rules.doctors
            .slice()
            .sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name, "ar"))
            .map((d) => (
              <details key={d.id} id={`r-${d.id}`} open={edit === d.id} className="card overflow-hidden">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-ink-50/60">
                  <span className={`min-w-0 flex-1 font-bold ${d.active ? "text-ink-950" : "text-ink-400 line-through"}`}>{d.name}</span>
                  <span className="text-xs text-ink-500">{d.branch === "khamis" ? t.khamis : t.abha}</span>
                  <span className="text-sm font-bold text-ink-800">{Math.round(d.rate * 1000) / 10}%</span>
                  {d.fee > 0 && <span className="text-xs text-ink-600">{t.fee}: {money(d.fee)}</span>}
                  <span className={`text-xs ${d.pmsNames.length ? "text-primary-800" : "font-bold text-accent-800"}`}>
                    {t.reportNames}: {d.pmsNames.length || "—"}
                  </span>
                </summary>
                <div className="border-t border-ink-100 px-4 py-4">
                  <DoctorForm doctor={d} t={t} locale={locale} names={names} />
                  <form action={deleteDoctorAction} className="mt-3">
                    <Hidden locale={locale} />
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmSubmit label={t.delete} confirmText={t.deleteConfirm} className="text-sm font-bold text-accent-800 underline" />
                  </form>
                </div>
              </details>
            ))}
        </div>
      )}
    </div>
  );
}

function DoctorForm({ doctor, t, locale, names }: { doctor?: CommDoctor; t: CommissionText; locale: Locale; names: string[] }) {
  const all = [...new Set([...(doctor?.pmsNames ?? []), ...names])];
  return (
    <form action={saveDoctorAction} className="mt-3 grid gap-3 sm:grid-cols-2">
      <Hidden locale={locale} />
      {doctor && <input type="hidden" name="id" value={doctor.id} />}
      <label className="text-sm font-semibold text-ink-700">
        {t.name}
        <input name="name" required defaultValue={doctor?.name ?? ""} className="input mt-1" />
      </label>
      <label className="text-sm font-semibold text-ink-700">
        {t.branch}
        <select name="branch" defaultValue={doctor?.branch ?? "abha"} className="input mt-1">
          <option value="abha">{t.abha}</option>
          <option value="khamis">{t.khamis}</option>
        </select>
      </label>
      <label className="text-sm font-semibold text-ink-700">
        {t.ratePct}
        <input name="rate" required defaultValue={doctor ? Math.round(doctor.rate * 1000) / 10 : ""} inputMode="decimal" dir="ltr" className="input mt-1" />
      </label>
      <label className="text-sm font-semibold text-ink-700">
        {t.feeMonthly}
        <input name="fee" defaultValue={doctor?.fee || ""} inputMode="decimal" dir="ltr" className="input mt-1" />
      </label>
      <label className="text-sm font-semibold text-ink-700 sm:col-span-2">
        {t.preItemsList}
        <input name="preItems" defaultValue={doctor?.preItems.join("، ") ?? ""} className="input mt-1" />
      </label>
      <label className="text-sm font-semibold text-ink-700 sm:col-span-2">
        {t.labsList}
        <input name="labs" defaultValue={doctor?.labs.join("، ") ?? ""} className="input mt-1" />
      </label>
      <label className="text-sm font-semibold text-ink-700 sm:col-span-2">
        {t.fixedList}
        <textarea name="fixed" rows={2} defaultValue={doctor?.fixed.map((f) => `${f.name} ${f.amount}`).join("\n") ?? ""} className="input mt-1" />
      </label>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-700 sm:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="implants" defaultChecked={doctor?.implantsBeforeRate} className="h-4 w-4 accent-primary-600" />
          {t.implantsBefore}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="noNegative" defaultChecked={doctor?.noNegative ?? true} className="h-4 w-4 accent-primary-600" />
          {t.noNegative}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="active" defaultChecked={doctor?.active ?? true} className="h-4 w-4 accent-primary-600" />
          {t.active}
        </label>
      </div>
      <fieldset className="min-w-0 sm:col-span-2">
        <legend className="text-sm font-semibold text-ink-700">{t.reportNames}</legend>
        <p className="text-xs text-ink-500">{t.reportNamesHint}</p>
        {all.length ? (
          <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto rounded-lg bg-ink-50 p-2 sm:grid-cols-2">
            {all.map((n) => (
              <label key={n} className="flex min-w-0 items-center gap-2 text-xs text-ink-700">
                <input type="checkbox" name="pmsNames" value={n} defaultChecked={doctor?.pmsNames.includes(n)} className="h-3.5 w-3.5 flex-shrink-0 accent-primary-600" />
                <span dir="auto" className="truncate">
                  {n}
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-xs text-ink-400">—</p>
        )}
      </fieldset>
      <div className="sm:col-span-2">
        <SubmitButton label={t.save} savedLabel={t.saved} />
      </div>
    </form>
  );
}

// --- Links ---

function LinksTab({ rules, t, locale }: { rules: CommRules; t: CommissionText; locale: Locale }) {
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-ink-500">{t.linksHint}</p>
      {rules.doctors.length === 0 && <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-ink-500">{t.noDoctors}</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {rules.doctors
          .filter((d) => d.active)
          .sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name, "ar"))
          .map((d) => {
            const path = d.key ? localePath(locale, `/doctor/${d.key}`) : "";
            const link = d.key ? `${proto}://${host}${path}` : "";
            return (
              <section key={d.id} id={`d-${d.id}`} className="card min-w-0 p-4">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 flex-shrink-0 text-primary-600" />
                  <h3 className="min-w-0 flex-1 truncate font-bold text-ink-950">{d.name}</h3>
                  <span className="text-xs text-ink-500">{d.branch === "khamis" ? t.khamis : t.abha}</span>
                </div>
                {link && (
                  <div className="mt-3">
                    <CopyField value={link} copyLabel={t.copy} copiedLabel={t.copied} />
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <form action={doctorLinkAction}>
                    <Hidden locale={locale} />
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmSubmit label={d.key ? t.regenerate : t.createLink} confirmText={d.key ? t.regenerateConfirm : undefined} className={d.key ? "btn-outline" : "btn-primary"} />
                  </form>
                  {link && (
                    <>
                      <a href={path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline">
                        <ExternalLink className="h-4 w-4" />
                        {t.openLink}
                      </a>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`${d.name}\n${link}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-semibold text-primary-700 hover:underline"
                      >
                        {t.whatsapp}
                      </a>
                    </>
                  )}
                </div>
              </section>
            );
          })}
      </div>
    </div>
  );
}
