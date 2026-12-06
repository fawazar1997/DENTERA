import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import "../../../../imaging.css";
import { IMAGING_COOKIE, keyMatches, readImagingSettings, sessionUserOf } from "@/lib/imaging/access";
import { ImagingEntry } from "@/components/imaging/ImagingEntry";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — ملف التصوير",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/**
 * Dentera Imaging at its secret link (dentera.com.sa/imaging/<key>): a wrong key, or the English
 * address, is a plain 404. The access code comes next; the app itself runs in the browser.
 */
export default async function ImagingPage({ params, searchParams }: { params: { locale: string; key: string }; searchParams: Record<string, string | undefined> }) {
  if (params.locale !== "ar" && params.locale !== "en") notFound();
  const lang = params.locale === "en" ? "en" : "ar";
  const settings = await readImagingSettings(true);
  if (!keyMatches(settings, params.key)) notFound();
  const user = sessionUserOf(settings, cookies().get(IMAGING_COOKIE)?.value);
  // Sample data on a developer's machine only (never on the live site).
  const local = process.env.NODE_ENV !== "production" && searchParams.local === "1";
  return (
    <div className="im-root" dir={lang === "en" ? "ltr" : "rtl"} lang={lang}>
      <ImagingEntry linkKey={params.key} local={local} signedIn={Boolean(user || local)} lang={lang} />
    </div>
  );
}
