// The date filter of the booking requests (board and dashboard): a named period or a custom range,
// by the day the request arrived in Riyadh time.

export type Period = "" | "today" | "yesterday" | "week" | "month" | "lastMonth" | "custom";
export const PERIODS: Period[] = ["", "today", "yesterday", "week", "month", "lastMonth", "custom"];

/** YYYY-MM-DD in Riyadh. */
export function riyadhDay(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date(iso));
}

/** A day plus n days (YYYY-MM-DD). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The first and last day of a period (inclusive); null where it is open. */
export function periodRange(p: Period, from = "", to = "", now = new Date()): { from: string | null; to: string | null } {
  const today = riyadhDay(now);
  switch (p) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "week":
      return { from: addDays(today, -6), to: today };
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "lastMonth": {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      return { from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
    case "custom": {
      // A reversed range is read the right way round.
      const [a, b] = from && to && from > to ? [to, from] : [from, to];
      return { from: a || null, to: b || null };
    }
    default:
      return { from: null, to: null };
  }
}

/** Whether a request that arrived at `createdAt` falls in the range. */
export function inRange(createdAt: string, range: { from: string | null; to: string | null }): boolean {
  if (!range.from && !range.to) return true;
  const day = riyadhDay(createdAt);
  return (!range.from || day >= range.from) && (!range.to || day <= range.to);
}
