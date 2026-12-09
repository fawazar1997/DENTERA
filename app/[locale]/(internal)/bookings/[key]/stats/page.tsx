import { notFound, redirect } from "next/navigation";
import { isLocale, defaultLocale, localePath } from "@/lib/i18n";
import { bookingsRole } from "@/lib/bookings";

export const dynamic = "force-dynamic";

/** The dashboard is now a tab of the booking-requests page (the supervisor's link only). */
export default async function BookingsStatsPage({ params }: { params: { locale: string; key: string } }) {
  if ((await bookingsRole(params.key)) !== "supervisor") notFound();
  redirect(`${localePath(isLocale(params.locale) ? params.locale : defaultLocale, `/bookings/${params.key}`)}?tab=stats`);
}
