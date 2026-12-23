import { describe, expect, it } from "vitest";
import { multiSheetWorkbook } from "@/lib/xlsxWrite";
import { readAllSheets, readFirstSheet } from "@/lib/spreadsheet";
import { importSheets, parseBirth, readLeave, tabOfSheet, timeline, readings } from "@/lib/sehhaImport";

// Synthetic rows only: the shapes the old spreadsheet has, no real patient data.
const HEAD = ["تاريخ الدخول", "رقم الملف", "اسم المريض", "رقم الهويه", "تاريخ الميلاد", "المهنة", "جهة العمل", "الطبيب المعالج", "تاريخ الاجازة", "اسم مدخل البيانات"];
const row = (...cells: (string | number)[]) => ({ cells });

const file = multiSheetWorkbook([
  {
    sheet: " الدور الثالث",
    headers: HEAD,
    rows: [
      row(45201, "123", "مراجع تجريبي أول", "1000000001", "15/7/1412", "معلم", "جهة تجريبية", "د. تجربة", "45201", "يومين"),
      row("", "", "مراجع تجريبي ثان", "1.00000001E9", "٨/٨/١٤٢٧", "طالب", "مدرسة", "د. تجربة", "18/3/1445و19/3/1445", "مشهد مراجعه"),
      row("", "", "مراجع تجريبي ثالث", "2000000003", "1990-05-01", "", "", "د. تجربة", "4/10", ""),
      row("", "", "", "", "", "", "", "د. بلا اسم مريض", "", ""),
      row("", "", "مراجعة تجريبية رابعة", "1000000004", "1/1/1420", "", "", "د. تجربة", "مشهد مراجعه", "موظفة"),
    ],
  },
  {
    sheet: "فرع الخميس ",
    headers: HEAD.slice(0, 9),
    rows: [row("29/4", "", "مراجع الخميس", "1000000005", "32991", "عامل", "شركة", "د. تجربة", "27-28/04/2025")],
  },
]);

describe("importing the old Sehha spreadsheet", () => {
  it("reads every sheet with its name; the first-sheet reader is unchanged", () => {
    const sheets = readAllSheets(file);
    expect(sheets.map((s) => s.name)).toEqual(["الدور الثالث", "فرع الخميس"]);
    expect(readFirstSheet(file)[0].C).toBe("اسم المريض");
    expect(sheets.map((s) => tabOfSheet(s.name))).toEqual(["f3", "khamis"]);
  });

  it("reads dates in their many forms", () => {
    const day = (cell: string, near: string) => readLeave(cell, near);
    expect(day("45201", "2023-10-02")).toEqual({ from: "2023-10-02", guess: false }); // Excel: 45000 is 2023-03-15
    expect(day("18/3/1445و19/3/1445", "2023-10-03")).toEqual({ from: "2023-10-03", to: "2023-10-04", guess: false });
    expect(day("27-28/09/2023", "2023-09-27")).toEqual({ from: "2023-09-27", to: "2023-09-28", guess: false });
    expect(day("28/09/2023-29/09/2023", "2023-09-27")).toEqual({ from: "2023-09-28", to: "2023-09-29", guess: false });
    expect(day("1445/3/4", "2023-09-19")).toEqual({ from: "2023-09-19", guess: false });
    expect(day("4/10", "2023-10-02")).toEqual({ from: "2023-10-04", guess: true });
    expect(day("23.0", "2026-02-20")).toEqual({ from: "2026-02-23", guess: true });
    expect(day("30-31-1", "2025-10-30")).toEqual({ from: "2025-10-30", to: "2025-11-01", guess: true });
    expect(day("23-24 اكتوبر", "2026-10-20")).toEqual({ from: "2026-10-23", to: "2026-10-24", guess: true });
    expect(day("27 مشهد /28 اجازة", "2023-10-26")).toEqual({ from: "2023-10-27", to: "2023-10-28", guess: true });
    // Not a date, a day that could be either month, and a wrong year: not read.
    expect(day("مشهد مراجعه", "2023-10-26")).toBeNull();
    expect(day("15", "2026-10-30")).toBeNull();
    expect(day("20/10/2017", "2023-10-20")).toBeNull();
    expect(parseBirth("1413/07/28")).toEqual({ date: "1413-07-28", cal: "h" });
    expect(parseBirth("12\\5\\1410")).toEqual({ date: "1410-05-12", cal: "h" });
    expect(parseBirth("32991")).toEqual({ date: "1990-04-28", cal: "g" });
  });

  it("follows the sheet's order: swapped months and typos don't drag it, day numbers land in their month", () => {
    const cells = ["45901", "2", "45906", "20/9/2019", "12", "20", "28", "1", "9", "14/10/2025", "45787"];
    const line = timeline(cells.map((c) => ({ readings: readings(c) })), "2025-01-01", "2025-12-31");
    const got = cells.map((c, i) => readLeave(c, line[i])?.from ?? null);
    expect(got.slice(0, 3)).toEqual(["2025-09-01", "2025-09-02", "2025-09-06"]);
    expect(got[3]).toBeNull();
    expect(got.slice(4, 10)).toEqual(["2025-09-12", "2025-09-20", "2025-09-28", "2025-10-01", "2025-10-09", "2025-10-14"]);
    expect([...line].sort()).toEqual(line);
  });

  it("imports the rows as old records: notes, kind, estimated dates and unread cells", () => {
    const { requests, summary } = importSheets(readAllSheets(file), "2026-12-23T10:00:00.000Z");
    expect(summary.f3).toEqual({ rows: 4, partial: 2, guessed: 1, noName: 1 });
    expect(summary.khamis.rows).toBe(1);
    const [a, b, c, d, e] = requests;
    expect(a).toMatchObject({ tab: "f3", entryDate: "2023-10-02", fileNo: "123", nationalId: "1000000001", birthDate: "1412-07-15", leaveFrom: "2023-10-02", kind: "leave", status: "archived", enteredBy: "" });
    // The last column is notes whatever its title says, and may name the kind.
    expect(a.notes).toBe("يومين");
    expect(a.approx).toBeUndefined();
    expect(b).toMatchObject({ leaveFrom: "2023-10-03", leaveTo: "2023-10-04", kind: "visit", nationalId: "", raw: { nationalId: "1.00000001E9" }, approx: { entryDate: true } });
    expect(c).toMatchObject({ leaveFrom: "2023-10-04", birthCal: "g", raw: { leave: "4/10" }, approx: { entryDate: true, leave: true } });
    expect(d).toMatchObject({ kind: "visit", leaveFrom: "", raw: { leave: "مشهد مراجعه" } });
    expect(e).toMatchObject({ tab: "khamis", entryDate: "2025-04-29", leaveFrom: "2025-04-27", leaveTo: "2025-04-28", raw: { entryDate: "29/4" } });
    expect(new Set(requests.map((r) => r.importKey)).size).toBe(5);
  });
});
