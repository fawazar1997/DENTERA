import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Locale } from "@/lib/i18n";

/** The big card a branch is entered by (forms and letters, Sehha requests): put on the button or link around the face. */
export const BRANCH_CARD =
  "group relative isolate flex min-h-[13rem] flex-col overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-ink-900 via-ink-950 to-ink-950 p-7 text-start text-white shadow-soft ring-1 ring-ink-900/10 transition duration-300 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-300";

export function BranchCardFace({ locale, over, name, note, enter }: { locale: Locale; /** The small line above the name. */ over: string; name: string; /** The pill at the bottom. */ note?: ReactNode; enter: string }) {
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  return (
    <>
      {/* The identity's fingerprint lines and tooth mark, as a watermark. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/fingerprint-corner.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -end-10 -top-10 -z-10 h-48 w-48 opacity-40 transition duration-500 [mask-image:radial-gradient(circle,black_30%,transparent_70%)] group-hover:scale-110"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/dentera-mark.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -end-6 -z-10 h-44 w-auto opacity-[0.12] transition duration-500 group-hover:-rotate-6 group-hover:opacity-20"
      />
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/dentera-mark.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
      </span>
      <span className="mt-5 text-xs font-semibold tracking-wide text-primary-300">{over}</span>
      <span className="mt-1 text-3xl font-extrabold leading-tight">{name}</span>
      <span className="mt-auto flex items-center justify-between gap-3 pt-6">
        <span>{note}</span>
        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white/80 transition group-hover:text-white">
          {enter}
          <Arrow className="h-4 w-4 transition rtl:group-hover:-translate-x-1 ltr:group-hover:translate-x-1" />
        </span>
      </span>
    </>
  );
}
