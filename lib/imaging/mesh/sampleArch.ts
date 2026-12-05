// A procedural dental arch (an open scan-like surface, in mm), for sample data and tests: a
// horseshoe of 14 teeth on the gum, cusps pointing +Z for the lower jaw and −Z for the upper one,
// both in the same (bite-registered) frame like an intraoral scanner exports them.

import type { Mesh } from "./core";

export function sampleArch(jaw: "upper" | "lower", opts: { segments?: number; across?: number } = {}): Mesh {
  const nu = opts.segments ?? 220;
  const nv = opts.across ?? 36;
  const R = 26; // half the arch width
  const D = 40; // arch depth
  const W = 11; // band width (lingual → buccal), plus the walls going down into the gingiva
  const positions: number[] = [];
  const colors: number[] = [];
  const sign = jaw === "lower" ? 1 : -1;
  // Upper arch slightly larger and its occlusal surface just above the lower one's (they touch in the bite).
  const scale = jaw === "upper" ? 1.06 : 1;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const th = Math.PI * (1 - u);
    const cx = R * scale * Math.cos(th);
    const cy = D * scale * Math.sin(th);
    // Normal of the arch curve in the plane.
    const tx = -R * Math.sin(th);
    const ty = D * Math.cos(th);
    const tl = Math.hypot(tx, ty);
    const nx = ty / tl;
    const ny = -tx / tl;
    const tooth = 0.5 + 0.5 * Math.cos(u * 14 * 2 * Math.PI);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      // Across: down the lingual wall (0–0.2), the occlusal band (0.2–0.8), down the buccal wall (0.8–1).
      let off: number;
      let h: number;
      if (v < 0.2) {
        off = -W / 2;
        h = (v / 0.2) * 10;
      } else if (v > 0.8) {
        off = W / 2;
        h = ((1 - v) / 0.2) * 10;
      } else {
        const w = (v - 0.2) / 0.6;
        off = -W / 2 + w * W;
        h = 10 + 3 * tooth * Math.sin(Math.PI * w);
      }
      // A ragged scan edge at the bottom.
      if (j === 0 || j === nv) h -= 1.5 * Math.abs(Math.sin(i * 1.7));
      const z = jaw === "lower" ? h : 22 - h; // upper: occlusal at z ≈ 12–9, gum up to 22
      positions.push(cx + nx * off, cy + ny * off, z * (sign === 1 ? 1 : 1));
      const gum = v < 0.2 || v > 0.8;
      colors.push(gum ? 200 : 240, gum ? 110 : 235, gum ? 110 : 220);
    }
  }
  const indices: number[] = [];
  const at = (i: number, j: number) => i * (nv + 1) + j;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (jaw === "lower") indices.push(a, b, c, a, c, d);
      else indices.push(a, c, b, a, d, c);
    }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices), colors: new Uint8Array(colors) };
}
