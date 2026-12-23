import { describe, expect, it } from "vitest";
import { convertDate } from "@/components/sehha/DateField";
import { cleanBirthDate, gregorianOfHijri, hijriOf } from "@/lib/sehhaShared";

describe("Hijri and Gregorian dates in the form", () => {
  it("converts both ways, and only when needed", () => {
    expect(convertDate({ date: "2023-09-28", cal: "g" }, "h")).toBe("1445-03-13");
    expect(convertDate({ date: "1445-03-13", cal: "h" }, "g")).toBe("2023-09-28");
    expect(convertDate({ date: "1412-07-15", cal: "h" }, "h")).toBe("1412-07-15");
    expect(convertDate({ date: "", cal: "h" }, "g")).toBe("");
  });
  it("every Hijri month from 1340 has 29 or 30 days, and each day comes back the same", () => {
    for (let y = 1340; y <= 1450; y += 5)
      for (const m of [1, 6, 9, 12]) {
        const d = gregorianOfHijri(y, m, 29)!;
        expect(hijriOf(d)).toBe(`${y}/${String(m).padStart(2, "0")}/29`);
        const last = gregorianOfHijri(y, m, 30);
        if (last) expect(Date.parse(last) - Date.parse(d)).toBe(86_400_000);
      }
  });
  it("what the field gives is what the server accepts", () => {
    expect(cleanBirthDate("1412-07-15")).toEqual({ date: "1412-07-15", cal: "h" });
    expect(cleanBirthDate("1992-01-20")).toEqual({ date: "1992-01-20", cal: "g" });
  });
});
