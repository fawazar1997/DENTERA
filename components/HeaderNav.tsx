import Link from "next/link";
import { ArrowLeft, ArrowRight, LayoutGrid } from "lucide-react";
import { localePath, type Locale } from "@/lib/i18n";

export const HOME_PILL = "inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-ink-950 hover:bg-sand-100";

/** The buttons at the top of the internal pages: one step back, and the page they all start from. */
export function HeaderNav({ locale, back, home }: { locale: Locale; /** Path of the step before (none on a first screen). */ back?: string; home?: { href: string; label: string } }) {
  const Back = locale === "ar" ? ArrowRight : ArrowLeft;
  return (
    <>
      {back && (
        <Link href={localePath(locale, back)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20">
          <Back className="h-4 w-4 flex-shrink-0" />
          {locale === "ar" ? "رجوع" : "Back"}
        </Link>
      )}
      {home && (
        <Link href={localePath(locale, home.href)} className={HOME_PILL}>
          <LayoutGrid className="h-4 w-4 flex-shrink-0" />
          {home.label}
        </Link>
      )}
    </>
  );
}
