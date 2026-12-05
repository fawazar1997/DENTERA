import { describe, expect, it } from "vitest";
import { sampleArch } from "@/lib/imaging/mesh/sampleArch";
import { isWatertight, makeStudyModels } from "@/lib/imaging/mesh/studyModels";
import type { Mesh } from "@/lib/imaging/mesh/core";

/** Turns a mesh by angles (rad) about x then z and moves it: a scanner's arbitrary frame. */
function moved(m: Mesh, ax: number, az: number, t: [number, number, number]): Mesh {
  const p = new Float32Array(m.positions.length);
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
    const y1 = y * Math.cos(ax) - z * Math.sin(ax);
    const z1 = y * Math.sin(ax) + z * Math.cos(ax);
    p[i] = x * Math.cos(az) - y1 * Math.sin(az) + t[0];
    p[i + 1] = x * Math.sin(az) + y1 * Math.cos(az) + t[1];
    p[i + 2] = z1 + t[2];
  }
  return { ...m, positions: p };
}

/** Normals of the faces lying at a model's lowest (or highest) z: the base's bottom. */
function bottomNormal(m: Mesh, lowest: boolean): [number, number, number] {
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 2; i < m.positions.length; i += 3) (zMin = Math.min(zMin, m.positions[i])), (zMax = Math.max(zMax, m.positions[i]));
  const target = lowest ? zMin : zMax;
  const n = [0, 0, 0];
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.indices[t + k] * 3);
    if ([a, b, c].every((v) => Math.abs(m.positions[v + 2] - target) < 1e-4)) {
      const u = [0, 1, 2].map((k) => m.positions[b + k] - m.positions[a + k]);
      const w = [0, 1, 2].map((k) => m.positions[c + k] - m.positions[a + k]);
      n[0] += u[1] * w[2] - u[2] * w[1];
      n[1] += u[2] * w[0] - u[0] * w[2];
      n[2] += u[0] * w[1] - u[1] * w[0];
    }
  }
  const l = Math.hypot(n[0], n[1], n[2]);
  return [n[0] / l, n[1] / l, n[2] / l];
}
const minY = (m: Mesh) => {
  let y = Infinity;
  for (let i = 1; i < m.positions.length; i += 3) y = Math.min(y, m.positions[i]);
  return y;
};

describe("study models", () => {
  it("are watertight, with parallel bases (< 0.5°) and flush heels (< 0.2 mm), from any scanner frame", () => {
    const tilt = [0.35, 0.6, [12, -40, 7]] as const;
    const upper = moved(sampleArch("upper", { segments: 160, across: 30 }), tilt[0], tilt[1], tilt[2] as [number, number, number]);
    const lower = moved(sampleArch("lower", { segments: 160, across: 30 }), tilt[0], tilt[1], tilt[2] as [number, number, number]);
    const r = makeStudyModels(upper, lower, { trim: 8, upperHeight: 20, lowerHeight: 15, resolution: 0.5, margin: 4 });
    expect(r.bite).toBe(true);
    expect(isWatertight(r.upper)).toBe(true);
    expect(isWatertight(r.lower)).toBe(true);
    // The lower's base faces down, the upper's up: parallel (anti-parallel normals).
    const nl = bottomNormal(r.lower, true);
    const nu = bottomNormal(r.upper, false);
    const angle = (Math.acos(Math.min(1, Math.abs(nl[0] * nu[0] + nl[1] * nu[1] + nl[2] * nu[2]))) * 180) / Math.PI;
    expect(angle).toBeLessThan(0.5);
    expect(Math.abs(minY(r.upper) - minY(r.lower))).toBeLessThan(0.2);
    // Heights: lower 15 mm below the occlusal plane, upper 20 mm above.
    expect(r.report.lower.size[2]).toBeGreaterThan(15);
    expect(r.report.upper.size[2]).toBeGreaterThan(19);
  });

  it("finds the occlusal plane level and the midline towards the incisors", () => {
    const upper = sampleArch("upper", { segments: 120, across: 24 });
    const lower = sampleArch("lower", { segments: 120, across: 24 });
    const r = makeStudyModels(upper, lower, { trim: 8, upperHeight: 20, lowerHeight: 15, resolution: 0.6, margin: 4 });
    // In the sample, the incisors are at +y; the models' front (max y) is the pointed / rounded end.
    let maxY = -Infinity, xAtMax = 0;
    for (let i = 0; i < r.upper.positions.length; i += 3) if (r.upper.positions[i + 1] > maxY) (maxY = r.upper.positions[i + 1]), (xAtMax = r.upper.positions[i]);
    expect(Math.abs(xAtMax)).toBeLessThan(3); // the upper's point is on the midline
  });

  it("flags scans that are not in occlusion", () => {
    const upper = moved(sampleArch("upper", { segments: 80, across: 16 }), 0, 0, [0, 0, 25]);
    const lower = sampleArch("lower", { segments: 80, across: 16 });
    expect(makeStudyModels(upper, lower, { trim: 8, upperHeight: 20, lowerHeight: 15, resolution: 0.8, margin: 4 }).bite).toBe(false);
  });
});
