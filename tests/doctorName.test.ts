import { sehhaDoctors } from "@/lib/sehhaShared";
import { describe, expect, it } from "vitest";
import { bareName, matchesDoctor } from "@/components/sehha/DoctorPicker";

describe("searching the doctors' list", () => {
  it("ignores the title and letter forms", () => {
    expect(bareName("أ.د. إبراهيم أحمد")).toBe("ابراهيم احمد");
    expect(bareName("د.ابراهيم احمد")).toBe("ابراهيم احمد");
    expect(bareName("دكتورة هبة")).toBe("هبه");
    expect(bareName("Dr. Sara")).toBe("sara");
    // A name that starts with د keeps it.
    expect(bareName("د. دعاء")).toBe("دعاء");
    expect(bareName("داود")).toBe("داود");
  });
});

describe("the doctors to choose from in a Sehha request", () => {
  const d = (nameAr: string, active: boolean, showInDirectory?: boolean) => ({ nameAr, nameEn: nameAr, active, showInDirectory });
  it("the directory's list: also who is hidden on the website, but not who is off both", () => {
    expect(sehhaDoctors([d("أ.د. ظاهر", true), d("أ.د. مخفي", false), d("د. بلا دليل", true, false), d("د. مغادر", false, false)], "ar").sort()).toEqual(["أ.د. ظاهر", "أ.د. مخفي", "د. بلا دليل"].sort());
  });
  it("is found with or without the space in a compound name, and with any title", () => {
    for (const typed of ["عبد العزيز", "عبدالعزيز", "أ. د. عبدالعزيز الشهراني", "الشهراني"]) expect(matchesDoctor("أ.د. عبدالعزيز الشهراني", bareName(typed)), typed).toBe(true);
    expect(matchesDoctor("أ.د. عبدالعزيز الشهراني", bareName("خالد"))).toBe(false);
  });
});
