import Link from "next/link";
import { MapPin } from "lucide-react";
import { SEHHA_BRANCHES, type SehhaBranch } from "@/lib/sehhaShared";
import type { SehhaText } from "@/lib/sehhaText";

/** Both branches side by side at the top of the page: one tap goes to the other branch's record. */
export function BranchSwitch({ branch, href, t }: { branch: SehhaBranch; href: Record<SehhaBranch, string>; t: SehhaText }) {
  return (
    <nav aria-label={t.changeBranch} className="grid grid-cols-2 gap-1 rounded-2xl border border-ink-100 bg-white p-1 shadow-sm sm:inline-grid">
      {SEHHA_BRANCHES.map((b) => (
        <Link
          key={b}
          href={href[b]}
          aria-current={b === branch ? "page" : undefined}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-extrabold transition ${
            b === branch ? "bg-primary-500 text-ink-950" : "text-ink-600 hover:bg-ink-50 hover:text-ink-950"
          }`}
        >
          <MapPin className="h-4 w-4" />
          {t.branches[b]}
        </Link>
      ))}
    </nav>
  );
}
