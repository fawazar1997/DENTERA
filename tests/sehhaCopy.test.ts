import { describe, expect, it } from "vitest";
import { pasteDay, requestText } from "@/components/sehha/copyText";
import { sehhaText } from "@/lib/sehhaText";
import type { SehhaRequest } from "@/lib/sehhaShared";

const r: SehhaRequest = {
  id: "x", tab: "f3", createdAt: "2026-12-05T09:00:00Z", entryDate: "2026-12-05", patientName: "مراجع تجريبي", nationalId: "1000000001",
  birthDate: "1412-07-15", birthCal: "h", doctor: "—", kind: "leave", leaveFrom: "2026-12-05", leaveTo: "2026-12-07", enteredBy: "موظفة", status: "new", history: [],
};

describe("copying a request", () => {
  it("gives days with two digits", () => {
    expect(pasteDay("2026-12-05")).toBe("05/12/2026");
    expect(pasteDay("")).toBe("");
  });
  it("copies what is there, a line each", () => {
    expect(requestText(r, sehhaText("ar")).split("\n")).toEqual([
      "اسم المريض: مراجع تجريبي", "رقم الهوية: 1000000001", "تاريخ الميلاد: 15/07/1412 هـ", "النوع: إجازة مرضية", "تاريخ الإجازة: 05/12/2026 - 07/12/2026",
    ]);
  });
  it("marks an estimated date, and adds the companion", () => {
    const text = requestText({ ...r, approx: { leave: true }, companion: { name: "والد تجريبي", nationalId: "1000000009", relation: "father" } }, sehhaText("ar"));
    expect(text).toContain("تاريخ الإجازة: ≈ 05/12/2026");
    expect(text).toContain("اسم المرافق: والد تجريبي (أب)\nرقم هوية المرافق: 1000000009");
  });
});
