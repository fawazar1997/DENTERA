import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { getDoctors } from "@/lib/db";
import { readSehha, sehhaRole, STAFF_DAYS } from "@/lib/sehha";
import { sehhaText } from "@/lib/sehhaText";
import { supervisorText } from "@/lib/supervisorText";
import { SehhaBoard } from "@/components/sehha/SehhaBoard";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — طلبات منصة صحة",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/**
 * The Sehha platform requests through a private link: the staff's (enter new requests and
 * follow the last 30 days) or the supervisor's (everything, statuses, Excel). A wrong key gets a 404.
 */
export default async function SehhaPage({ params, searchParams }: { params: { locale: string; key: string }; searchParams: { old?: string } }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const role = await sehhaRole(params.key);
  if (!role) notFound();
  const t = sehhaText(locale);
  const st = supervisorText(locale);
  const ar = locale === "ar";
  const [{ requests }, doctors] = await Promise.all([readSehha(), getDoctors().catch(() => [])]);
  const since = Date.now() - STAFF_DAYS * 86_400_000;
  // The staff link only carries the recent requests; the rest never leave the server.
  // The supervisor sees the old spreadsheet's records on request (thousands of rows).
  const old = searchParams.old === "1";
  const archivedCount = requests.filter((r) => r.status === "archived").length;
  const shown =
    role === "staff" ? requests.filter((r) => Date.parse(r.createdAt) >= since) : old ? requests : requests.filter((r) => r.status !== "archived");
  const names = doctors.filter((d) => d.active).map((d) => (ar ? d.nameAr : d.nameEn)).sort((a, b) => a.localeCompare(b, ar ? "ar" : "en"));
  const other = ar ? "en" : "ar";
  const Back = ar ? ArrowRight : ArrowLeft;
  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="container-x py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0 sm:h-9" />
              <span className="truncate text-base font-bold text-white sm:text-lg">{t.title}</span>
            </div>
            <Link href={localePath(other, `/sehha/${params.key}`)} className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:text-white">
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
              <Lock className="h-3.5 w-3.5" />
              {role === "supervisor" ? st.internal : t.internalStaff}
            </span>
            {role === "supervisor" && (
              <Link href={localePath(locale, `/supervisor/${params.key}`)} className="inline-flex items-center gap-1 text-xs font-semibold text-sand-200 hover:text-white">
                <Back className="h-3.5 w-3.5" />
                {st.home}
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="container-x py-6">
        <p className="mb-4 text-sm text-ink-500">{t.subtitle}</p>
        <SehhaBoard
          requests={shown}
          role={role}
          linkKey={params.key}
          doctors={names}
          exportHref={role === "supervisor" ? `/api/sehha/export?key=${encodeURIComponent(params.key)}` : undefined}
          archived={role === "supervisor" ? { count: archivedCount, shown: old, href: localePath(locale, `/sehha/${params.key}${old ? "" : "?old=1"}`) } : undefined}
          t={t}
        />
      </main>
    </div>
  );
}
