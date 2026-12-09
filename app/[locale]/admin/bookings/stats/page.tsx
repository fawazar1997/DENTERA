import { redirect } from "next/navigation";
import { isLocale, defaultLocale, localePath } from "@/lib/i18n";

/** The dashboard is now a tab of the booking-requests page. */
export default function AdminBookingsStatsPage({ params }: { params: { locale: string } }) {
  redirect(`${localePath(isLocale(params.locale) ? params.locale : defaultLocale, "/admin/bookings")}?tab=stats`);
}
