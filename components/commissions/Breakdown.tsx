import type { CommLine } from "@/lib/commissionTypes";
import { money, type CommissionText } from "@/lib/commissionText";

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

/** One doctor's month, line by line (from the revenue to the net due). */
export function Breakdown({ line, t }: { line: CommLine; t: CommissionText }) {
  const rows: { label: string; value: number; sign?: "-" | "="; sub?: string; strong?: boolean }[] = [
    { label: t.revenue, value: line.revenue },
    { label: t.tax, value: line.tax, sign: "-" },
    { label: t.netRevenue, value: line.netRevenue, sign: "=", strong: true },
  ];
  if (line.fee) rows.push({ label: t.fee, value: line.fee, sign: "-" });
  if (line.implantsCost)
    rows.push({ label: t.implants, value: line.implantsCost, sign: "-", sub: line.implants.map((i) => `${i.name} ${i.count} × ${money(i.price)}`).join("، ") });
  if (line.preTotal) rows.push({ label: t.preItems, value: line.preTotal, sign: "-", sub: line.preItems.map((i) => `${i.name}: ${money(i.amount)}`).join("، ") });
  if (line.base !== line.netRevenue) rows.push({ label: t.base, value: line.base, sign: "=", strong: true });
  rows.push({ label: `${t.rateAmount} (${pct(line.rate)}${line.noNegative ? ` — ${t.noNegativeNote}` : ""})`, value: line.rateAmount, sign: "=", strong: true });
  if (line.materials || line.labsTotal) {
    rows.push({ label: t.materialsLine, value: line.materials });
    if (line.labsTotal) rows.push({ label: t.labs, value: line.labsTotal, sub: line.labs.map((i) => `${i.name}: ${money(i.amount)}`).join("، ") });
    rows.push({ label: `${t.share} (${pct(line.shareRate)})`, value: line.share, sign: "-" });
  }
  if (line.fixedTotal) rows.push({ label: t.fixed, value: line.fixedTotal, sign: "-", sub: line.fixed.map((i) => `${i.name}: ${money(i.amount)}`).join("، ") });

  return (
    <dl className="divide-y divide-ink-100 text-sm">
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-3 py-2">
          <dt className={`min-w-0 ${r.strong ? "font-bold text-ink-900" : "text-ink-600"}`}>
            {r.label}
            {r.sub && <span className="mt-0.5 block text-xs font-normal text-ink-500">{r.sub}</span>}
          </dt>
          <dd dir="ltr" className={`flex-shrink-0 tabular-nums ${r.strong ? "font-bold text-ink-900" : "text-ink-700"}`}>
            {r.sign === "-" && r.value !== 0 ? "−" : ""}
            {money(r.value)}
          </dd>
        </div>
      ))}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-primary-50 px-3 py-2.5">
        <dt className="font-extrabold text-ink-950">{t.net}</dt>
        <dd dir="ltr" className={`text-base font-extrabold tabular-nums ${line.net < 0 ? "text-accent-800" : "text-ink-950"}`}>
          {line.net < 0 ? "−" : ""}
          {money(Math.abs(line.net))}
        </dd>
      </div>
    </dl>
  );
}
