import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import "../../../../imaging.css";
import { IMAGING_COOKIE, keyMatches, readImagingSettings, sessionUserOf } from "@/lib/imaging/access";
import { ImagingLogin } from "@/components/imaging/ImagingLogin";
import { ImagingRoot } from "@/components/imaging/ImagingRoot";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "دنتيرا — ملف التصوير",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/**
 * Dentera Imaging at its secret link (dentera.com.sa/imaging/<key>): a wrong key, or the English
 * address, is a plain 404. The access code comes next; the app itself runs in the browser.
 */
export default async function ImagingPage({ params, searchParams }: { params: { locale: string; key: string }; searchParams: Record<string, string | undefined> }) {
  if (params.locale !== "ar") notFound();
  const settings = await readImagingSettings(true);
  if (!keyMatches(settings, params.key)) notFound();
  const user = sessionUserOf(settings, cookies().get(IMAGING_COOKIE)?.value);
  // Sample data on a developer's machine only (never on the live site).
  const local = process.env.NODE_ENV !== "production" && searchParams.local === "1";
  return (
    <div className="im-root" dir="rtl" lang="ar">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&display=swap" />
      {user || local ? <ImagingRoot linkKey={params.key} local={local} /> : <ImagingLogin linkKey={params.key} />}
    </div>
  );
}
