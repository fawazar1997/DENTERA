import { describe, expect, it } from "vitest";
import { multiSheetWorkbook } from "@/lib/xlsxWrite";
import { readAllSheets, readFirstSheet } from "@/lib/spreadsheet";
import { datesIn, importSheets, parseBirth, parseLeave, tabOfSheet } from "@/lib/sehhaImport";

// Synthetic rows only: the shapes the old spreadsheet has, no real patient data.
const HEAD = ["تاريخ الدخول", "رقم الملف", "اسم المريض", "رقم الهويه", "تاريخ الميلاد", "المهنة", "جهة العمل", "الطبيب المعالج", "تاريخ الاجازة", "اسم مدخل البيانات"];
const row = (...cells: (string | number)[]) => ({ cells });

const file = multiSheetWorkbook([
  {
    sheet: " الدور الثالث",
    headers: HEAD,
    rows: [
      row(45201, "123", "مراجع تجريبي أول", "1000000001", "15/7/1412", "معلم", "جهة تجريبية", "د. تجربة", "45201", "موظفة"),
      row("", "", "مراجع تجريبي ثان", "1.00000001E9", "٨/٨/١٤٢٧", "طالب", "مدرسة", "د. تجربة", "18/3/1445و19/3/1445", "موظفة"),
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
    expect(datesIn("45201", "")).toEqual(["2023-10-02"]); // Excel: 45000 is 2023-03-15
    expect(datesIn("18/3/1445و19/3/1445", "")).toEqual(["2023-10-03", "2023-10-04"]);
    expect(datesIn("27-28/09/2023", "")).toEqual(["2023-09-27", "2023-09-28"]);
    expect(datesIn("1445/3/4", "")).toEqual(["2023-09-19"]);
    expect(datesIn("4/10", "2023-10-02")).toEqual(["2023-10-04"]);
    expect(parseLeave("21-22-23", "2023-10-20")).toMatchObject({ from: "2023-10-21", to: "2023-10-23", full: false });
    expect(parseLeave("27 مشهد /28 اجازة", "2023-10-20")).toMatchObject({ from: "2023-10-27", to: "2023-10-28", kind: "leave" });
    expect(parseBirth("1413/07/28")).toEqual({ date: "1413-07-28", cal: "h" });
    expect(parseBirth("12\\5\\1410")).toEqual({ date: "1410-05-12", cal: "h" });
    expect(parseBirth("32991")).toEqual({ date: "1990-04-28", cal: "g" });
  });

  it("imports the rows as old records, keeping unread cells as written", () => {
    const { requests, summary } = importSheets(readAllSheets(file), "2026-12-23T10:00:00.000Z");
    expect(summary.f3).toEqual({ rows: 4, partial: 2, noName: 1 });
    expect(summary.khamis.rows).toBe(1);
    const [a, b, c, d] = requests;
    expect(a).toMatchObject({ tab: "f3", entryDate: "2023-10-02", fileNo: "123", nationalId: "1000000001", birthDate: "1412-07-15", leaveFrom: "2023-10-02", status: "archived" });
    // No entry date: dated by its leave; a damaged ID (Excel lost digits) is kept as written.
    expect(b).toMatchObject({ entryDate: "2023-10-03", leaveFrom: "2023-10-03", leaveTo: "2023-10-04", nationalId: "", raw: { nationalId: "1.00000001E9" }, birthDate: "1427-08-08" });
    // A day/month alone takes the year of the days around it.
    expect(c).toMatchObject({ leaveFrom: "2023-10-04", birthCal: "g", enteredBy: "—" });
    expect(d).toMatchObject({ kind: "visit", leaveFrom: "", raw: { leave: "مشهد مراجعه" } });
    expect(requests[4]).toMatchObject({ tab: "khamis", entryDate: "2025-04-29", leaveFrom: "2025-04-27", leaveTo: "2025-04-28" });
    expect(new Set(requests.map((r) => r.importKey)).size).toBe(5);
  });
});
