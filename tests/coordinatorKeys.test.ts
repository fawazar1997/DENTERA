import { describe, expect, it } from "vitest";
import { applyDistribution, giveKeys, type CoordinatorsFile } from "@/lib/coordinators";

describe("coordinators' private links", () => {
  it("gives a link to coordinators without one, and keeps existing links", () => {
    const data: CoordinatorsFile = {
      coordinators: [
        { id: "a", name: "A", active: true, key: "kept-key-kept-key-kept-key" },
        { id: "b", name: "B", active: true },
      ],
      assignments: [],
    };
    expect(giveKeys(data)).toBe(true);
    expect(data.coordinators[0].key).toBe("kept-key-kept-key-kept-key");
    expect(data.coordinators[1].key).toMatch(/^[\w-]{32}$/);
    expect(giveKeys(data)).toBe(false);
  });

  it("a coordinator created by importing a distribution gets her link", () => {
    const data: CoordinatorsFile = { coordinators: [], assignments: [] };
    applyDistribution(data, [{ line: 2, coordinator: "C", doctor: "D", branch: "abha", target: 1, doctorId: "d" }], "2026-12-01");
    expect(data.coordinators).toHaveLength(1);
    expect(data.coordinators[0].key).toMatch(/^[\w-]{32}$/);
  });
});
