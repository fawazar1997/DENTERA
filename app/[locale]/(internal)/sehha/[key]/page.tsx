import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock, MapPin } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { getDoctors, getSettings } from "@/lib/db";
import { branchOfTab, readSehha, sehhaBranch, sehhaRole, SEHHA_BRANCHES, STAFF_DAYS } from "@/lib/sehha";
import { sehhaText } from "@/lib/sehhaText";
import { supervisorText } from "@/lib/supervisorText";
import { SehhaBoard } from "@/components/sehha/SehhaBoard";
import { BranchSwitch } from "@/components/sehha/BranchSwitch";
import { Logo } from "@/components/Logo";
import { HeaderNav } from "@/components/HeaderNav";
import { DeviceHome } from "@/components/DeviceHome";
import { documentsText } from "@/lib/documentsText";
import { BRANCH_CARD, BranchCardFace } from "@/components/BranchCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — طلبات منصة صحة",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/**
 * The Sehha platform requests through a private link: the staff's (enter new requests and
 * follow the last 30 days) or the supervisor's (everything, statuses, Excel). A wrong key gets a 404.
 * It opens on the choice of branch, as forms and letters do; each branch's page carries its own record only.
 */
export default async function SehhaPage({ params, searchParams }: { params: { locale: string; key: string }; searchParams: { branch?: string } }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const role = await sehhaRole(params.key);
  if (!role) notFound();
  const t = sehhaText(locale);
  const st = supervisorText(locale);
  const ar = locale === "ar";
  const [{ requests }, doctors, settings] = await Promise.all([readSehha(), getDoctors().catch(() => []), getSettings()]);
  const since = Date.now() - STAFF_DAYS * 86_400_000;
  // The staff link only carries the recent requests; the rest never leave the server.
  // The old spreadsheet's records are the control panel's, unless it shows them in this link.
  const old = (role === "supervisor" ? settings.sehhaOldForSupervisor : settings.sehhaOldForStaff) === true;
  const current = old ? requests : requests.filter((r) => r.status !== "archived");
  const shown = role === "staff" && !old ? current.filter((r) => Date.parse(r.createdAt) >= since) : current;
  const names = doctors.filter((d) => d.active).map((d) => (ar ? d.nameAr : d.nameEn)).sort((a, b) => a.localeCompare(b, ar ? "ar" : "en"));
  const branch = sehhaBranch(searchParams.branch);
  const page = `/sehha/${params.key}`;
  const other = ar ? "en" : "ar";
  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="container-x py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0 sm:h-9" />
              <span className="truncate text-base font-bold text-white sm:text-lg">{t.title}</span>
            </div>
            <Link href={localePath(other, `${page}${branch ? `?branch=${branch}` : ""}`)} className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:text-white">
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
              <Lock className="h-3.5 w-3.5" />
              {role === "supervisor" ? st.internal : t.internalStaff}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <HeaderNav locale={locale} back={branch ? page : undefined} home={role === "supervisor" ? { href: `/supervisor/${params.key}`, label: st.home } : undefined} />
              {role === "staff" && <DeviceHome locale={locale} labels={{ systems: documentsText(locale).back, supervisor: st.home }} />}
            </div>
          </div>
        </div>
      </header>
      <main className="container-x py-6">
        {branch ? (
          <>
            {role === "supervisor" ? (
              <>
                <h1 className="sr-only">{t.branches[branch]}</h1>
                <BranchSwitch branch={branch} href={{ abha: localePath(locale, `${page}?branch=abha`), khamis: localePath(locale, `${page}?branch=khamis`) }} t={t} />
              </>
            ) : (
              // The staff go back to the choice, so nobody files a request under the wrong branch.
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="flex items-center gap-2 text-xl font-extrabold text-ink-950">
                  <MapPin className="h-5 w-5 text-primary-600" />
                  {t.branches[branch]}
                </h1>
                <Link href={localePath(locale, page)} className="btn-outline py-2 text-sm">
                  {t.changeBranch}
                </Link>
              </div>
            )}
            <p className="mb-4 mt-2 text-sm text-ink-500">{t.subtitle}</p>
            <SehhaBoard
              key={branch}
              branch={branch}
              requests={shown.filter((r) => branchOfTab(r.tab) === branch)}
              role={role}
              linkKey={params.key}
              doctors={names}
              oldShown={old}
              exportHref={role === "supervisor" ? `/api/sehha/export?branch=${branch}&key=${encodeURIComponent(params.key)}` : undefined}
              t={t}
            />
          </>
        ) : (
          <div className="mx-auto max-w-3xl pt-4 sm:pt-8">
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/dentera-mark.svg" alt="" aria-hidden="true" className="mx-auto h-14 w-auto opacity-90" />
              <h1 className="mt-4 text-2xl font-extrabold text-ink-950 sm:text-3xl">{t.chooseBranch}</h1>
              <p className="mt-2 text-sm text-ink-500 sm:text-base">{t.chooseBranchHint}</p>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              {SEHHA_BRANCHES.map((b) => {
                const waiting = shown.filter((r) => r.status === "new" && branchOfTab(r.tab) === b).length;
                return (
                  <Link key={b} href={localePath(locale, `${page}?branch=${b}`)} className={BRANCH_CARD}>
                    <BranchCardFace
                      locale={locale}
                      over={t.branchOver[b]}
                      name={t.branchCity[b]}
                      note={
                        waiting > 0 && (
                          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-sand-200">
                            {t.newCount} {waiting}
                          </span>
                        )
                      }
                      enter={t.enter}
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
