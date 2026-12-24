import { describe, expect, it } from "vitest";
import { officialDoctor } from "@/lib/financeNames";
import type { Doctor } from "@/lib/types";

const doctor = (id: string, nameEn: string, pmsNames?: string) => ({ id, nameEn, nameAr: "", pmsNames }) as Doctor;

describe("a doctor's name in the clinic system", () => {
  const list = [doctor("a", "Dr. Test Alfamily", "Dr.Test Other\nTest Third"), doctor("b", "Dr. Sample Person")];

  it("finds a doctor written under another name, in either branch and with any spacing", () => {
    for (const n of ["Dr.Test Other", "Dr. Test  Other", "test other", "Dr. Test Other - Khamis", "Dr.Test Other-Khamis", "Dr. Test Third"]) expect(officialDoctor(n, list)?.id).toBe("a");
  });
  it("still matches by spelling, and doesn't guess from the first name alone", () => {
    expect(officialDoctor("Dr. Test Al Family", list)?.id).toBe("a");
    expect(officialDoctor("Dr. Test Someone", list)).toBeUndefined();
    expect(officialDoctor("Dr. Sample Person", list)?.id).toBe("b");
  });
  it("the name written for a doctor wins over another doctor's similar spelling; the same name on two doctors counts for neither", () => {
    expect(officialDoctor("Dr. Sample Person", [list[1], doctor("c", "Dr. Else Where", "Dr. Sample Person")])?.id).toBe("c");
    expect(officialDoctor("Dr. X Y", [doctor("d", "Dr. One Two", "X Y"), doctor("e", "Dr. Three Four", "X Y")])).toBeUndefined();
  });
});
