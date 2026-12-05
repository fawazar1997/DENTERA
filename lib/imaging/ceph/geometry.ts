// Cephalometric geometry: pure functions on image coordinates (y pointing down). Angles come from
// vectors, so they don't depend on which way the patient faces; signed distances are positive on
// the anterior side (the side of a line away from Sella).

import type { LandmarkId, Pt } from "../types";

export type Points = Partial<Record<LandmarkId, Pt>>;
type V = { x: number; y: number };

export const v = (p: Pt, q: Pt): V => ({ x: q.x - p.x, y: q.y - p.y });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y;
const cross = (a: V, b: V) => a.x * b.y - a.y * b.x;
const len = (a: V) => Math.hypot(a.x, a.y);
export const dist = (p: Pt, q: Pt) => len(v(p, q));

/** Unsigned angle between two vectors, degrees (0–180). */
export function angle(u: V, w: V): number {
  const c = dot(u, w) / (len(u) * len(w));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}
/** Angle between two lines (0–90). */
export const acute = (u: V, w: V) => {
  const a = angle(u, w);
  return Math.min(a, 180 - a);
};

/** Distance of P from the line through A and B, positive on the side away from S. */
export function signedDistance(P: Pt, A: Pt, B: Pt, S: Pt): number {
  const d = v(A, B);
  const side = (q: Pt) => cross(d, v(A, q));
  const d0 = Math.abs(side(P)) / len(d);
  return Math.sign(side(P)) === Math.sign(side(S)) ? -d0 : d0;
}

/** The point at distance 1 along the perpendicular to (A→B) through N (for N-perpendicular to FH). */
const perpThrough = (N: Pt, A: Pt, B: Pt): Pt => {
  const d = v(A, B);
  return { x: N.x - d.y, y: N.y + d.x };
};

export const MEASURES = [
  "SNA", "SNB", "ANB", "SN_GoGn", "SN_MP", "FMA", "IMPA", "FMIA", "U1_NA_deg", "U1_NA_mm", "L1_NB_deg", "L1_NB_mm",
  "Interincisal", "Saddle", "Articular", "Gonial", "BjorkSum", "JarabakRatio", "U1_Palatal", "MMPA", "LAFH_pct",
  "Nperp_A", "Nperp_Pog", "Co_A", "Co_Gn", "MaxMandDiff", "LAFH_mm",
] as const;
export type MeasureId = (typeof MEASURES)[number];

/** Which landmarks each measurement needs (a row with missing points lists them). */
export const NEEDS: Record<MeasureId, LandmarkId[]> = {
  SNA: ["S", "N", "A"],
  SNB: ["S", "N", "B"],
  ANB: ["S", "N", "A", "B"],
  SN_GoGn: ["S", "N", "Go", "Gn"],
  SN_MP: ["S", "N", "Go", "Me"],
  FMA: ["Po", "Or", "Go", "Me"],
  IMPA: ["L1A", "L1T", "Me", "Go"],
  FMIA: ["Po", "Or", "Go", "Me", "L1A", "L1T"],
  U1_NA_deg: ["U1A", "U1T", "N", "A"],
  U1_NA_mm: ["U1T", "N", "A", "S"],
  L1_NB_deg: ["L1A", "L1T", "N", "B"],
  L1_NB_mm: ["L1T", "N", "B", "S"],
  Interincisal: ["U1T", "U1A", "L1T", "L1A"],
  Saddle: ["N", "S", "Ar"],
  Articular: ["S", "Ar", "Go"],
  Gonial: ["Ar", "Go", "Me"],
  BjorkSum: ["N", "S", "Ar", "Go", "Me"],
  JarabakRatio: ["S", "Go", "N", "Me"],
  U1_Palatal: ["U1A", "U1T", "ANS", "PNS"],
  MMPA: ["PNS", "ANS", "Go", "Me"],
  LAFH_pct: ["ANS", "Me", "N"],
  Nperp_A: ["N", "Po", "Or", "A", "S"],
  Nperp_Pog: ["N", "Po", "Or", "Pog", "S"],
  Co_A: ["Co", "A"],
  Co_Gn: ["Co", "Gn"],
  MaxMandDiff: ["Co", "A", "Gn"],
  LAFH_mm: ["ANS", "Me"],
};
/** Measurements in mm (shown «—» until the ruler is calibrated). */
export const LINEAR: MeasureId[] = ["U1_NA_mm", "L1_NB_mm", "Nperp_A", "Nperp_Pog", "Co_A", "Co_Gn", "MaxMandDiff", "LAFH_mm"];

export function missing(id: MeasureId, p: Points): LandmarkId[] {
  return NEEDS[id].filter((k) => !p[k]);
}

/** Every measurement that its points (and, for mm, the calibration) allow; null otherwise. */
export function measure(p: Points, mmPerPx?: number): Record<MeasureId, number | null> {
  const out = {} as Record<MeasureId, number | null>;
  const P = p as Required<Points>;
  const mm = (x: number) => (mmPerPx ? x * mmPerPx : null);
  const f: Record<MeasureId, () => number | null> = {
    SNA: () => angle(v(P.N, P.S), v(P.N, P.A)),
    SNB: () => angle(v(P.N, P.S), v(P.N, P.B)),
    ANB: () => angle(v(P.N, P.S), v(P.N, P.A)) - angle(v(P.N, P.S), v(P.N, P.B)),
    SN_GoGn: () => acute(v(P.S, P.N), v(P.Go, P.Gn)),
    SN_MP: () => acute(v(P.S, P.N), v(P.Go, P.Me)),
    FMA: () => acute(v(P.Po, P.Or), v(P.Go, P.Me)),
    IMPA: () => angle(v(P.L1A, P.L1T), v(P.Me, P.Go)),
    FMIA: () => 180 - acute(v(P.Po, P.Or), v(P.Go, P.Me)) - angle(v(P.L1A, P.L1T), v(P.Me, P.Go)),
    U1_NA_deg: () => acute(v(P.U1A, P.U1T), v(P.N, P.A)),
    U1_NA_mm: () => mm(signedDistance(P.U1T, P.N, P.A, P.S)),
    L1_NB_deg: () => acute(v(P.L1A, P.L1T), v(P.N, P.B)),
    L1_NB_mm: () => mm(signedDistance(P.L1T, P.N, P.B, P.S)),
    Interincisal: () => angle(v(P.U1T, P.U1A), v(P.L1T, P.L1A)),
    Saddle: () => angle(v(P.S, P.N), v(P.S, P.Ar)),
    Articular: () => angle(v(P.Ar, P.S), v(P.Ar, P.Go)),
    Gonial: () => angle(v(P.Go, P.Ar), v(P.Go, P.Me)),
    BjorkSum: () => angle(v(P.S, P.N), v(P.S, P.Ar)) + angle(v(P.Ar, P.S), v(P.Ar, P.Go)) + angle(v(P.Go, P.Ar), v(P.Go, P.Me)),
    JarabakRatio: () => (dist(P.S, P.Go) / dist(P.N, P.Me)) * 100,
    U1_Palatal: () => angle(v(P.U1A, P.U1T), v(P.ANS, P.PNS)),
    MMPA: () => acute(v(P.PNS, P.ANS), v(P.Go, P.Me)),
    LAFH_pct: () => (dist(P.ANS, P.Me) / dist(P.N, P.Me)) * 100,
    Nperp_A: () => mm(signedDistance(P.A, P.N, perpThrough(P.N, P.Po, P.Or), P.S)),
    Nperp_Pog: () => mm(signedDistance(P.Pog, P.N, perpThrough(P.N, P.Po, P.Or), P.S)),
    Co_A: () => mm(dist(P.Co, P.A)),
    Co_Gn: () => mm(dist(P.Co, P.Gn)),
    MaxMandDiff: () => mm(dist(P.Co, P.Gn) - dist(P.Co, P.A)),
    LAFH_mm: () => mm(dist(P.ANS, P.Me)),
  };
  for (const id of MEASURES) out[id] = missing(id, p).length ? null : f[id]();
  return out;
}

/** mm per image pixel from the ruler: two clicked points and the real distance. */
export const mmPerPxOf = (c?: { p1: Pt; p2: Pt; mm: number }) => (c && c.mm > 0 && dist(c.p1, c.p2) > 0 ? c.mm / dist(c.p1, c.p2) : undefined);
