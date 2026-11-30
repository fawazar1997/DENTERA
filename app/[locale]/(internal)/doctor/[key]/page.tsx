import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, Lock } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { sameKey } from "@/lib/finance";
import { readMonth, readMonths, readRules, type CommLine, type CommPayment } from "@/lib/commissions";
import { commissionText, dmy, money, monthName } from "@/lib/commissionText";
import { Breakdown } from "@/components/commissions/Breakdown";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  return {
    title: params.locale === "en" ? "Dentera — My commission" : "Dentera — نسبتي",
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

/**
 * A doctor's private link (Control Panel → نسب الأطباء → روابط الأطباء): their
 * approved months only — commission, due, paid and when. A wrong or replaced
 * key gets a plain 404.
 */
export default async function DoctorCommissionPage({ params }: { params: { locale: string; key: string } }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const rules = await readRules();
  const doctor = rules.doctors.find((d) => d.key && sameKey(d.key, params.key));
  if (!doctor) notFound();
  const t = commissionText(locale);

  // Approved months only, newest first.
  const months: { month: string; line: CommLine; paid?: CommPayment; approvedAt: string }[] = [];
  for (const m of (await readMonths()).reverse()) {
    const data = await readMonth(m);
    const line = data.approved?.lines[doctor.id];
    if (line) months.push({ month: m, line, paid: data.payments[doctor.id], approvedAt: data.approved!.at });
  }
  const year = new Date().toISOString().slice(0, 4);
  const paidYear = months.filter((x) => x.paid && x.paid.paidOn.startsWith(year)).reduce((s, x) => s + x.paid!.amount, 0);
  const due = months.filter((x) => !x.paid && x.line.net > 0).reduce((s, x) => s + x.line.net, 0);
  const other = locale === "ar" ? "en" : "ar";

  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0" />
              <span className="truncate text-base font-bold text-white">{t.myTitle}</span>
            </div>
            <Link
              href={localePath(other, `/doctor/${params.key}`)}
              className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:text-white"
            >
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <p className="mt-3 text-lg font-extrabold text-white">{doctor.name}</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
            <Lock className="h-3.5 w-3.5" />
            {t.internal}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="card p-4">
            <p className="text-xs text-ink-500">{t.totalDue}</p>
            <p dir="ltr" className="mt-1 text-end text-2xl font-extrabold tabular-nums text-ink-950">{money(due)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-ink-500">
              {t.totalPaidYear} {year}
            </p>
            <p dir="ltr" className="mt-1 text-end text-2xl font-extrabold tabular-nums text-primary-800">{money(paidYear)}</p>
          </div>
        </div>
        {months.length === 0 ? (
          <p className="card px-4 py-8 text-center text-ink-500">{t.noMonths}</p>
        ) : (
          months.map(({ month, line, paid, approvedAt }, i) => (
            <details key={month} open={i === 0} className="card overflow-hidden">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="min-w-0 flex-1 font-bold text-ink-950">{monthName(month, locale)}</span>
                {paid ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-bold text-primary-900">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.paidOnDate} {dmy(paid.paidOn)}
                  </span>
                ) : line.net > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sand-100 px-2.5 py-0.5 text-xs font-bold text-ink-800">
                    <Clock className="h-3.5 w-3.5" />
                    {t.awaitingPayment}
                  </span>
                ) : (
                  <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-bold text-ink-600">{t.nothingDue}</span>
                )}
                <span dir="ltr" className={`font-extrabold tabular-nums ${line.net < 0 ? "text-accent-800" : "text-ink-950"}`}>
                  {line.net < 0 ? "−" : ""}
                  {money(Math.abs(line.net))}
                </span>
              </summary>
              <div className="border-t border-ink-100 px-4 py-3">
                <Breakdown line={line} t={t} />
                <p className="mt-2 text-xs text-ink-500">
                  {t.approvedOn} {dmy(approvedAt)}
                  {paid?.ref ? ` · ${paid.ref}` : ""}
                </p>
              </div>
            </details>
          ))
        )}
      </main>
    </div>
  );
}
