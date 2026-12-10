import { COORDINATORS_PAUSED } from "@/lib/features";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { bookingsRole } from "@/lib/bookings";
import { riyadhDate } from "@/lib/financeMetrics";
import { loadCoordinatorsView } from "@/lib/financeCache";
import { coordinatorByKey } from "@/lib/coordinators";
import type { CoordinatorsView as View } from "@/lib/coordinatorData";
import { supervisorText } from "@/lib/supervisorText";
import { CoordinatorsView, coordState } from "@/components/coordinators/CoordinatorsView";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — أداء المنسقات",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/**
 * The coordinators' monthly performance (read-only): every coordinator through the supervisor link,
 * or only her own through a coordinator's private link. A wrong key gets a 404.
 */
export default async function SupervisorCoordinatorsPage({ params, searchParams }: { params: { locale: string; key: string }; searchParams: Record<string, string | undefined> }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  if (COORDINATORS_PAUSED) notFound();
  const supervisor = (await bookingsRole(params.key)) === "supervisor";
  const me = supervisor ? null : await coordinatorByKey(params.key);
  if (!supervisor && !me) notFound();
  const t = supervisorText(locale);
  const ar = locale === "ar";
  const base = localePath(locale, `/coordinators/${params.key}`);
  const state = me ? { ...coordState(searchParams), c: me.id } : coordState(searchParams);
  const lang = ar ? "ar" : "en";
  const months: string[] = [];
  for (let m = riyadhDate().slice(0, 7), i = 0; i < 12; i++, m = prevMonth(m)) months.unshift(m);
  const other = ar ? "en" : "ar";
  const Back = ar ? ArrowRight : ArrowLeft;
  // A coordinator's link: the other coordinators are dropped here, on the server.
  const own = (v: View): View => (me ? { ...v, coordinators: v.coordinators.filter((c) => c.id === me.id) } : v);
  const load = async (m: string) => own(await loadCoordinatorsView(m, lang));
  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="container-x py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0 sm:h-9" />
              <span className="truncate text-base font-bold text-white sm:text-lg">{me ? `${t.coordinatorMine} — ${me.name}` : t.coordinatorsTitle}</span>
            </div>
            <Link href={localePath(other, `/coordinators/${params.key}`)} className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:text-white">
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
              <Lock className="h-3.5 w-3.5" />
              {me ? t.coordinatorPrivate : t.internal}
            </span>
            {supervisor && (
              <Link href={localePath(locale, `/supervisor/${params.key}`)} className="inline-flex items-center gap-1 text-xs font-semibold text-sand-200 hover:text-white">
                <Back className="h-3.5 w-3.5" />
                {t.home}
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="container-x py-6">
        <CoordinatorsView
          view={state.mode === "month" ? await load(state.month) : undefined}
          compare={state.mode === "compare" ? await Promise.all(state.range.map(load)) : undefined}
          single={Boolean(me)}
          locale={locale}
          months={months}
          base={base}
          state={state}
        />
      </main>
    </div>
  );
}
