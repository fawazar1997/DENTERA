import { describe, expect, it } from "vitest";
import { completes, correctFromCsv } from "@/lib/sehhaCsv";
import { importSheets } from "@/lib/sehhaImport";
import { parseCsv } from "@/lib/spreadsheet";
import type { SehhaRequest } from "@/lib/sehhaShared";

// Synthetic rows only.
const at = "2026-12-23T10:00:00.000Z";
const HEAD = { A: "تاريخ الدخول", B: "رقم الملف", C: "اسم المريض", D: "رقم الهويه", E: "تاريخ الميلاد", F: "المهنة", G: "جهة العمل", H: "الطبيب المعالج", I: "تاريخ الاجازة", J: "اسم مدخل البيانات" };
const sheet = (rows: Record<string, string>[]) => importSheets([{ name: "الدور الثالث", rows: [HEAD, ...rows] }], at).requests.map((r, i) => ({ id: `r${i}`, ...r })) as SehhaRequest[];
const old = sheet([
  { C: "مراجع تجريبي أول", D: "1.02345679E9", E: "15/7/1412", I: "45201" },
  { C: "مراجع تجريبي ثان", D: "1000000002", E: "1/1/1420", I: "45202" },
  { C: "مراجع تجريبي أول", D: "1.02345679E9", E: "15/7/1412", I: "45230" },
  { C: "مراجع تجريبي ثالث", D: "1.0999999E9", E: "2/2/1400", I: "45231" },
]);
const csv = parseCsv(
  [
    Object.values(HEAD).join(",") + ",,",
    "2/10,,مراجع تجريبي أول,1023456789,15/7/1412,,,,2/10,اجازه,,",
    "3/10,,مراجع تجريبي ثان,1000000002,1/1/1420,,,,3/10,,,",
    ",,مراجع تجريبي أول,1023456789,15/7/1412,,,,31/10,,,",
    ",,مراجع تجريبي ثالث,2055555555,2/2/1400,,,,1/11/2023,,,",
    ",,مراجع جديد تجريبي,1000000009,3/3/1410,,,,2/11/2023,مشهد,,",
  ].join("\n")
);
let n = 0;
const run = (list: SehhaRequest[], file = "ورقة.csv") => correctFromCsv(list, csv, file, at, () => `new${n++}`);

describe("correcting the old records from a CSV sheet", () => {
  it("knows the ID a damaged number was cut from", () => {
    expect(completes("1.02345679E9", "1023456789")).toBe(true);
    expect(completes("1.0234567E9", "1023456789")).toBe(true);
    expect(completes("1.02345679E9", "1023456889")).toBe(false);
    expect(completes("1.02345679E9", "2023456789")).toBe(false);
    expect(completes("12/3/1400", "1023456789")).toBe(false);
  });

  it("fixes IDs in place, adds only the new row, and never takes an ID that doesn't fit", () => {
    const r = run(old)!;
    expect({ tab: r.tab, fixed: r.fixed, added: r.added, left: r.left }).toEqual({ tab: "f3", fixed: 2, added: 1, left: 1 });
    expect(r.requests.map((x) => x.nationalId)).toEqual(["1023456789", "1000000002", "1023456789", "", "1000000009"]);
    expect(r.requests.slice(0, 4).map((x) => [x.id, x.leaveFrom])).toEqual(old.map((x) => [x.id, x.leaveFrom]));
    expect(r.requests[0].raw?.nationalId).toBeUndefined();
    expect(r.requests[4]).toMatchObject({ status: "archived", kind: "visit", tab: "f3", leaveFrom: "2023-11-02" });
  });

  it("changes nothing the second time, and keeps status and history", () => {
    const worked = old.map((x, i) => (i ? x : { ...x, status: "issued" as const, history: [{ at, by: "م", status: "issued" as const }] }));
    const first = run(worked)!;
    expect(first.requests[0]).toMatchObject({ nationalId: "1023456789", status: "issued" });
    expect(first.requests[0].history).toHaveLength(1);
    expect(run(first.requests)).toMatchObject({ fixed: 0, added: 0, left: 1 });
  });

  it("goes by the patients, not the file's name, and refuses a sheet it doesn't know", () => {
    expect(run(old, "الدور الرابع.csv")?.tab).toBe("f3");
    expect(run([], "ورقة 3.csv")).toBeNull();
    expect(run([], "الدور الرابع.csv")).toMatchObject({ tab: "f4", added: 5 });
  });
});
