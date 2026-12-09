import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, LayoutGrid, Lock } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { bookingsRole } from "@/lib/bookings";
import { getBookingsBoardData } from "@/lib/bookingBoard";
import { bookingStatsText } from "@/lib/bookingStatsText";
import { supervisorText } from "@/lib/supervisorText";
import { BookingsStats } from "@/components/BookingsStats";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — لوحة أداء طلبات الحجز",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/** The supervisor's performance dashboard of the booking requests (the supervisor's private link only). */
export default async function BookingsStatsPage({ params }: { params: { locale: string; key: string } }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  if ((await bookingsRole(params.key)) !== "supervisor") notFound();
  const data = await getBookingsBoardData(locale);
  const t = bookingStatsText(locale);
  const other = locale === "ar" ? "en" : "ar";
  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="container-x py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0 sm:h-9" />
              <span className="truncate text-base font-bold text-white sm:text-lg">{t.title}</span>
            </div>
            <Link
              href={localePath(other, `/bookings/${params.key}/stats`)}
              className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:border-primary-400 hover:text-white"
            >
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
              <Lock className="h-3.5 w-3.5 flex-shrink-0" />
              {supervisorText(locale).internal}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={localePath(locale, `/bookings/${params.key}`)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <ArrowRight className="h-4 w-4 flex-shrink-0 ltr:-scale-x-100" />
                {t.back}
              </Link>
              <Link
                href={localePath(locale, `/supervisor/${params.key}`)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink-950 hover:bg-sand-100"
              >
                <LayoutGrid className="h-4 w-4 flex-shrink-0" />
                {supervisorText(locale).home}
              </Link>
            </div>
          </div>
        </div>
      </header>
      <main className="container-x min-w-0 py-5 sm:py-6">
        <p className="mb-4 text-sm text-ink-500">{t.subtitle}</p>
        <BookingsStats
          bookings={data.bookings}
          departments={data.departments}
          branches={data.branches}
          extensions={data.extensions}
          locale={locale}
          labels={data.labels}
          t={t}
        />
      </main>
    </div>
  );
}
