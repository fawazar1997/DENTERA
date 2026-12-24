import { describe, expect, it } from "vitest";
import { officialDoctor } from "@/lib/financeNames";
import { migrate } from "@/lib/migrations";
import seed from "@/data/seed.json";
import type { Database, Doctor } from "@/lib/types";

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

describe("the clinic system names filled in for the doctors", () => {
  const fresh = () => ({ branches: [], partners: [], ...structuredClone(seed) }) as unknown as Database;
  const db = migrate(fresh());
  const named = db.doctors.filter((d) => d.pmsNames);

  it("every name leads to its own doctor, in both branches", () => {
    expect(named.length).toBeGreaterThanOrEqual(27);
    for (const d of named) for (const n of d.pmsNames!.split("\n")) for (const end of ["", " - Khamis", "-Khamis"]) expect(officialDoctor(n + end, db.doctors)?.id, n + end).toBe(d.id);
  });
  it("a name written in the control panel is kept", () => {
    const own = fresh();
    own.doctors[0].pmsNames = "Dr. My Own";
    expect(migrate(own).doctors[0].pmsNames).toBe("Dr. My Own");
  });
});
