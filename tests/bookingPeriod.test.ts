import { describe, expect, it } from "vitest";
import { addDays, inRange, periodRange } from "@/lib/bookingPeriod";

// 2026-12-09 10:00 in Riyadh (07:00 UTC).
const now = new Date("2026-12-09T07:00:00Z");

describe("booking periods", () => {
  it("names the right days (Riyadh)", () => {
    expect(periodRange("today", "", "", now)).toEqual({ from: "2026-12-09", to: "2026-12-09" });
    expect(periodRange("yesterday", "", "", now)).toEqual({ from: "2026-12-08", to: "2026-12-08" });
    expect(periodRange("week", "", "", now)).toEqual({ from: "2026-12-03", to: "2026-12-09" });
    expect(periodRange("month", "", "", now)).toEqual({ from: "2026-12-01", to: "2026-12-09" });
    expect(periodRange("lastMonth", "", "", now)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(periodRange("", "", "", now)).toEqual({ from: null, to: null });
  });

  it("takes a custom range either way round, or open at one end", () => {
    expect(periodRange("custom", "2026-12-05", "2026-11-20", now)).toEqual({ from: "2026-11-20", to: "2026-12-05" });
    expect(periodRange("custom", "2026-11-20", "", now)).toEqual({ from: "2026-11-20", to: null });
  });

  it("counts a request by its Riyadh day", () => {
    // 22:30 UTC on 8 December is 01:30 on 9 December in Riyadh.
    expect(inRange("2026-12-08T22:30:00Z", { from: "2026-12-09", to: "2026-12-09" })).toBe(true);
    expect(inRange("2026-12-08T20:30:00Z", { from: "2026-12-09", to: "2026-12-09" })).toBe(false);
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
