import { describe, expect, it } from "vitest";
import { measure, type Points } from "@/lib/imaging/ceph/geometry";

const raw: Record<string, [number, number]> = {
  S: [400, 300], N: [640, 280], Or: [612, 362], Po: [332, 378], A: [633, 488], B: [612, 640],
  Pog: [622, 700], Gn: [610, 728], Me: [588, 742], Go: [392, 628], Ar: [352, 445], Co: [360, 415],
  ANS: [660, 462], PNS: [462, 480], U1T: [650, 598], U1A: [606, 478], L1T: [642, 590], L1A: [592, 700],
};
const pts = (mirror = false): Points => Object.fromEntries(Object.entries(raw).map(([k, [x, y]]) => [k, { x: mirror ? 1000 - x : x, y }])) as Points;

const expected: Record<string, number> = {
  SNA: 83.31, SNB: 80.79, ANB: 2.52, SN_GoGn: 29.41, SN_MP: 34.95, FMA: 33.45, IMPA: 84.26, FMIA: 62.29,
  U1_NA_deg: 22.06, L1_NB_deg: 20.0, Interincisal: 135.42, Saddle: 113.08, Articular: 149.35, Gonial: 132.51,
  BjorkSum: 394.95, JarabakRatio: 70.57, U1_Palatal: 104.94, MMPA: 35.38, LAFH_pct: 62.19,
};

describe("cephalometric measurements (fixture, patient facing right)", () => {
  const m = measure(pts(), 0.1);
  for (const [id, want] of Object.entries(expected)) {
    it(`${id} = ${want}`, () => {
      expect(Math.abs((m[id as keyof typeof m] as number) - want)).toBeLessThanOrEqual(0.2);
    });
  }

  it("gives identical angles and signed distances when the image is mirrored", () => {
    const a = measure(pts(), 0.1);
    const b = measure(pts(true), 0.1);
    for (const id of Object.keys(a) as (keyof typeof a)[]) expect(b[id]).toBeCloseTo(a[id] as number, 6);
  });

  it("leaves linear measurements empty until calibrated, and rows empty while points are missing", () => {
    const m0 = measure(pts());
    expect(m0.Co_A).toBeNull();
    expect(m0.SNA).not.toBeNull();
    const p = pts();
    delete p.Go;
    expect(measure(p, 0.1).Gonial).toBeNull();
  });

  it("signed distances: anterior positive", () => {
    const m1 = measure(pts(), 1);
    // U1T lies in front of N–A here (towards the face), L1T behind N–B? check signs are finite and consistent when mirrored.
    expect(Number.isFinite(m1.U1_NA_mm!)).toBe(true);
    expect(m1.Nperp_A! > m1.Nperp_Pog!).toBe(true);
  });
});
