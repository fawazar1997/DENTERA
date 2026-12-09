"use client";

import { useState, type ReactNode } from "react";
import { ListChecks, TrendingUp } from "lucide-react";

export type BookingsTab = "requests" | "stats";

/**
 * The booking-requests page's two tabs: the requests and the performance dashboard. Both stay
 * mounted (the hidden one too), so the board keeps refreshing the data and the edits in progress,
 * and the dashboard always shows the current requests. The tab is kept in the address (?tab=stats).
 */
export function BookingsTabs({
  initial,
  labels,
  requests,
  stats,
}: {
  initial: BookingsTab;
  labels: { requests: string; stats: string };
  requests: ReactNode;
  stats: ReactNode;
}) {
  const [tab, setTab] = useState<BookingsTab>(initial);
  const pick = (next: BookingsTab) => {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      if (next === "stats") url.searchParams.set("tab", "stats");
      else url.searchParams.delete("tab");
      window.history.replaceState(null, "", url);
    } catch {
      // The address just isn't updated.
    }
  };
  const items: { id: BookingsTab; label: string; icon: typeof ListChecks }[] = [
    { id: "requests", label: labels.requests, icon: ListChecks },
    { id: "stats", label: labels.stats, icon: TrendingUp },
  ];
  return (
    <div>
      <div role="tablist" className="mb-5 grid grid-cols-2 rounded-full sm:inline-flex border border-ink-100 bg-white p-1 shadow-sm">
        {items.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => pick(id)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition ${
              tab === id ? "bg-ink-950 text-white" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" hidden={tab !== "requests"}>
        {requests}
      </div>
      <div role="tabpanel" hidden={tab !== "stats"}>
        {stats}
      </div>
    </div>
  );
}
