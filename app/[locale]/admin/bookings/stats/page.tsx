import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { getBookingsBoardData } from "@/lib/bookingBoard";
import { bookingStatsText } from "@/lib/bookingStatsText";
import { requireAdminPage } from "@/lib/adminSession";
import { BookingsStats } from "@/components/BookingsStats";

export const dynamic = "force-dynamic";

/** Control Panel → Booking requests → performance dashboard. */
export default async function AdminBookingsStatsPage({ params }: { params: { locale: string } }) {
  await requireAdminPage(params.locale);
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const data = await getBookingsBoardData(locale);
  const t = bookingStatsText(locale);
  return (
    <div className="container-x py-10">
      <Link href={localePath(locale, "/admin/bookings")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline">
        <ArrowRight className="h-4 w-4 ltr:-scale-x-100" />
        {t.back}
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-ink-950">{t.title}</h1>
      <p className="mt-1 max-w-3xl text-ink-500">{t.subtitle}</p>
      <div className="mt-6">
        <BookingsStats
          bookings={data.bookings}
          departments={data.departments}
          branches={data.branches}
          extensions={data.extensions}
          locale={locale}
          labels={data.labels}
          t={t}
        />
      </div>
    </div>
  );
}
