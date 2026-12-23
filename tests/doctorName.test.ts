import { describe, expect, it } from "vitest";
import { bareName } from "@/components/sehha/DoctorPicker";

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
