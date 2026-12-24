import { describe, expect, it } from "vitest";
import { checkSehhaInput, cleanBirthDate, cleanNationalId, hijriOf, lastChange, personName, type SehhaInput } from "@/lib/sehhaShared";

// Synthetic values only (no real patient data).
const base: SehhaInput = {
  tab: "f3",
  entryDate: "2026-12-20",
  fileNo: "١٢٣٤٥",
  patientName: "مراجع تجريبي الأول",
  nationalId: "1000000001",
  birthDate: "15/7/1412",
  profession: "معلم",
  employer: "جهة تجريبية",
  doctor: "د. تجربة",
  kind: "leave",
  leaveFrom: "2026-12-20",
  leaveTo: "2026-12-21",
  enteredBy: "موظفة تجريبية",
};
const today = "2026-12-20";

describe("Sehha request checks", () => {
  it("accepts a complete sick leave, cleaned", () => {
    const r = checkSehhaInput(base, today);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ fileNo: "12345", birthDate: "1412-07-15", birthCal: "h", leaveTo: "2026-12-21" });
  });

  it("national ID / iqama: 10 digits from 1 or 2, Arabic digits too; passports with letters", () => {
    expect(cleanNationalId("١٠٠٠٠٠٠٠٠١")).toBe("1000000001");
    expect(cleanNationalId("2000000002")).toBe("2000000002");
    expect(cleanNationalId("3000000003")).toBeNull();
    expect(cleanNationalId("100000000")).toBeNull();
    expect(cleanNationalId("ab12345")).toBe("AB12345");
  });

  it("birth dates: Hijri or Gregorian, day first or year first", () => {
    expect(cleanBirthDate("٨/٨/١٤٢٧")).toEqual({ date: "1427-08-08", cal: "h" });
    expect(cleanBirthDate("1413/07/28")).toEqual({ date: "1413-07-28", cal: "h" });
    expect(cleanBirthDate("25-1-1997")).toEqual({ date: "1997-01-25", cal: "g" });
    expect(cleanBirthDate("31/2/1999")).toBeNull();
    expect(cleanBirthDate("5/81400")).toBeNull();
    expect(cleanBirthDate("1/13/1410")).toBeNull();
  });

  it("names the field that's wrong", () => {
    expect(checkSehhaInput({ ...base, patientName: "اسم" }, today)).toEqual({ ok: false, field: "patientName" });
    expect(checkSehhaInput({ ...base, nationalId: "123" }, today)).toEqual({ ok: false, field: "nationalId" });
    expect(checkSehhaInput({ ...base, leaveTo: "2026-12-19" }, today)).toEqual({ ok: false, field: "leave" });
    expect(checkSehhaInput({ ...base, leaveTo: "" }, today)).toEqual({ ok: false, field: "leaveTo" });
    expect(checkSehhaInput({ ...base, entryDate: "2026-12-25" }, today)).toEqual({ ok: false, field: "entryDate" });
  });

  it("a visit note needs no employer and has one day", () => {
    const r = checkSehhaInput({ ...base, kind: "visit", employer: "", profession: "", leaveTo: "2026-12-23" }, today);
    expect(r.ok && r.value.leaveTo).toBe(undefined);
  });

  it("shows the Hijri day", () => {
    expect(hijriOf("2026-12-20")).toMatch(/^14\d\d\/\d\d\/\d\d$/);
  });

  it("a child's leave needs no file number, occupation or employer; one day is both ends", () => {
    const r = checkSehhaInput({ ...base, fileNo: "", profession: "", employer: "", leaveTo: base.leaveFrom }, today);
    expect(r.ok).toBe(true);
    if (r.ok) for (const k of ["fileNo", "profession", "employer", "leaveTo", "companion"]) expect(k in r.value).toBe(false);
  });

  it("checks the companion only when there is one", () => {
    const c = { name: "مرافق تجريبي", nationalId: "١٠٠٠٠٠٠٠٠٩", relation: "father", birthDate: "1405-02-03", profession: "معلم", employer: "" };
    const r = checkSehhaInput({ ...base, companion: c }, today);
    expect(r.ok && r.value.companion).toEqual({ name: "مرافق تجريبي", nationalId: "1000000009", relation: "father", birthDate: "1405-02-03", birthCal: "h", profession: "معلم" });
    expect(checkSehhaInput({ ...base, companion: { ...c, name: "مرافق" } }, today)).toEqual({ ok: false, field: "companionName" });
    expect(checkSehhaInput({ ...base, companion: { ...c, nationalId: base.nationalId } }, today)).toEqual({ ok: false, field: "companionId" });
    expect(checkSehhaInput({ ...base, companion: { ...c, birthDate: "99/99/9" } }, today)).toEqual({ ok: false, field: "companionBirth" });
    const plain = checkSehhaInput({ ...base, companion: { name: c.name, nationalId: c.nationalId, relation: "x" } }, today);
    expect(plain.ok && plain.value.companion).toEqual({ name: c.name, nationalId: "1000000009" });
  });

  it("an old record can be years old and not say when the leave ended; a new one can't", () => {
    const old = { ...base, entryDate: "2023-10-02", leaveFrom: "2023-10-02", leaveTo: "" };
    expect(checkSehhaInput(old, today, true).ok).toBe(true);
    expect(checkSehhaInput(old, today)).toEqual({ ok: false, field: "entryDate" });
    expect(checkSehhaInput({ ...old, leaveFrom: "2029-10-02" }, today, true)).toEqual({ ok: false, field: "leave" });
  });
});

describe("who changed a request", () => {
  it("a name is at least two letters", () => {
    expect(personName("  سجى  ")).toBe("سجى");
    expect(personName(" ")).toBeNull();
    expect(personName(undefined)).toBeNull();
  });
  it("the last change isn't the entry itself, except on an old record", () => {
    const entry = { at: "2026-12-20T08:00:00.000Z", by: "أولى", status: "new" as const };
    const edit = { at: "2026-12-21T08:00:00.000Z", by: "ثانية", edit: true };
    expect(lastChange({ history: [entry] })).toBeUndefined();
    expect(lastChange({ history: [entry, edit] })?.by).toBe("ثانية");
    expect(lastChange({ history: [edit], importKey: "k" })?.by).toBe("ثانية");
  });
  it("an old record that has nobody who entered it stays so", () => {
    expect(checkSehhaInput({ ...base, enteredBy: "" }, today).ok).toBe(false);
    const r = checkSehhaInput({ ...base, enteredBy: "" }, today, true);
    expect(r.ok && r.value.enteredBy).toBe("");
  });
});
