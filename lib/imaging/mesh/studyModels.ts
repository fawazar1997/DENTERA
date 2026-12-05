// Study models on orthodontic (ABO-style) bases from a bite-registered upper and lower scan.
//
// 1. Common frame: the scanner's own (both arches already in occlusion; never moved apart).
// 2. Occlusal plane: a least-squares plane through the occlusal-most points of both arches;
//    midline: the arch's symmetry axis in that plane, pointing to the incisors.
// 3. Both arches are turned so the occlusal plane is horizontal (z = 0) and the midline is +y.
// 4. Each model is one watertight solid: the arch surface seen from the occlusal side (sampled on a
//    fine grid), trimmed at a depth into the gingiva, standing on a base whose footprint is pointed
//    in front for the upper and rounded for the lower, with angled sides and a flat heel square to
//    the midline. Both bases are parallel to the occlusal plane and their heels are flush.

import type { Mesh } from "./core";

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Eigenvectors of a symmetric 3×3 matrix (Jacobi), sorted by eigenvalue, largest first. */
function eigen(m: number[][]): { values: number[]; vectors: V3[] } {
  const a = m.map((r) => [...r]);
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++)
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return { values: order.map((i) => a[i][i]), vectors: order.map((i) => [v[0][i], v[1][i], v[2][i]] as V3) };
}

function covariance(pts: V3[]): { mean: V3; cov: number[][] } {
  const mean: V3 = [0, 0, 0];
  for (const p of pts) for (let k = 0; k < 3; k++) mean[k] += p[k] / pts.length;
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of pts) {
    const d = sub(p, mean);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += (d[i] * d[j]) / pts.length;
  }
  return { mean, cov };
}

const points = (m: Mesh, step = 1): V3[] => {
  const out: V3[] = [];
  for (let i = 0; i < m.positions.length; i += 3 * step) out.push([m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
  return out;
};

export type Frame = { origin: V3; x: V3; y: V3; z: V3 };

/**
 * The occlusal frame: z = occlusal plane normal (towards the upper jaw), y = midline (towards the
 * incisors), origin on the occlusal plane. Also whether the two scans touch (bite-registered).
 */
export function occlusalFrame(upper: Mesh, lower: Mesh): { frame: Frame; bite: boolean; gap: number } {
  const up = points(upper, Math.max(1, Math.floor(upper.positions.length / 3 / 40000)));
  const lo = points(lower, Math.max(1, Math.floor(lower.positions.length / 3 / 40000)));
  // A first normal: the thinnest direction of both arches together, oriented lower → upper.
  const all = covariance([...up, ...lo]);
  let n = all.cov ? eigen(all.cov).vectors[2] : ([0, 0, 1] as V3);
  const cu = covariance(up).mean;
  const cl = covariance(lo).mean;
  if (dot(n, sub(cu, cl)) < 0) n = [-n[0], -n[1], -n[2]];
  // Occlusal-most points: the top 12% of the lower arch and the bottom 12% of the upper one.
  const cut = (pts: V3[], top: boolean) => {
    const h = pts.map((p) => dot(p, n)).sort((a, b) => a - b);
    const t = top ? h[Math.floor(h.length * 0.88)] : h[Math.floor(h.length * 0.12)];
    return pts.filter((p) => (top ? dot(p, n) >= t : dot(p, n) <= t));
  };
  const occ = [...cut(lo, true), ...cut(up, false)];
  const plane = covariance(occ);
  let z = eigen(plane.cov).vectors[2];
  if (dot(z, n) < 0) z = [-z[0], -z[1], -z[2]];
  // Bite: the upper's lowest occlusal level against the lower's highest.
  const loTop = Math.max(...lo.map((p) => dot(p, z)));
  const upBottom = Math.min(...up.map((p) => dot(p, z)));
  const gap = upBottom - loTop;
  // Midline: in the plane, the axis across the arch is the widest spread; the midline is square to it.
  const proj = occ.map((p) => {
    const d = sub(p, plane.mean);
    const h = dot(d, z);
    return [d[0] - h * z[0], d[1] - h * z[1], d[2] - h * z[2]] as V3;
  });
  const e = eigen(covariance(proj).cov).vectors;
  const across = norm(e[0]);
  let y = norm(crossV(z, across));
  // Towards the incisors: the end of the midline where the arch is narrowest.
  const along = proj.map((p) => dot(p, y));
  const lo5 = Math.min(...along);
  const hi5 = Math.max(...along);
  const spread = (from: number, to: number) => {
    const w = proj.filter((_, i) => along[i] >= from && along[i] <= to).map((p) => dot(p, across));
    return w.length ? Math.max(...w) - Math.min(...w) : 0;
  };
  const span = hi5 - lo5;
  if (spread(hi5 - span * 0.15, hi5) > spread(lo5, lo5 + span * 0.15)) y = [-y[0], -y[1], -y[2]];
  const x = norm(crossV(y, z));
  return { frame: { origin: plane.mean, x, y, z }, bite: gap < 2 && gap > -6, gap };
}

/** The mesh's points in the frame (x across, y forward, z up from the occlusal plane). */
export function toFrame(m: Mesh, f: Frame): Float32Array {
  const out = new Float32Array(m.positions.length);
  for (let i = 0; i < m.positions.length; i += 3) {
    const d: V3 = [m.positions[i] - f.origin[0], m.positions[i + 1] - f.origin[1], m.positions[i + 2] - f.origin[2]];
    out[i] = dot(d, f.x);
    out[i + 1] = dot(d, f.y);
    out[i + 2] = dot(d, f.z);
  }
  return out;
}

type Poly = [number, number][];
function inside(poly: Poly, x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The base outline: flat heel at y0, angled sides, pointed (upper) or rounded (lower) front. */
export function footprint(kind: "upper" | "lower", xL: number, xR: number, y0: number, y1: number): Poly {
  const ys = y0 + (y1 - y0) * 0.5;
  const cx = (xL + xR) / 2;
  const taper = (xR - xL) * 0.06; // sides lean in slightly towards the front
  if (kind === "upper")
    return [
      [xL, y0],
      [xR, y0],
      [xR - taper, ys],
      [cx, y1],
      [xL + taper, ys],
    ];
  const poly: Poly = [
    [xL, y0],
    [xR, y0],
  ];
  const rx = (xR - xL) / 2 - taper;
  for (let i = 0; i <= 24; i++) {
    const a = (Math.PI * i) / 24;
    poly.push([cx + rx * Math.cos(a), ys + (y1 - ys) * Math.sin(a)]);
  }
  return poly;
}

export type ModelOptions = { trim: number; upperHeight: number; lowerHeight: number; resolution: number; margin: number };
export const DEFAULT_MODEL: ModelOptions = { trim: 10, upperHeight: 20, lowerHeight: 15, resolution: 0.3, margin: 4 };

/**
 * One model as a closed solid. `pos` is in the occlusal frame; for the upper jaw the frame is
 * mirrored (z → −z) so both are built "teeth up", then mirrored back.
 */
function buildModel(pos: Float32Array, idx: Uint32Array, kind: "upper" | "lower", y0: number, o: ModelOptions): Mesh {
  const s = kind === "upper" ? -1 : 1;
  const zTop = -o.trim; // the base's top (the trim depth)
  const zBottom = -(kind === "upper" ? o.upperHeight : o.lowerHeight);
  // The kept part of the arch (above the trim level) gives the footprint's size.
  let xL = Infinity, xR = -Infinity, yMax = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    if (s * pos[i + 2] < zTop) continue;
    xL = Math.min(xL, pos[i]);
    xR = Math.max(xR, pos[i]);
    yMax = Math.max(yMax, pos[i + 1]);
  }
  const cx = (xL + xR) / 2;
  const half = Math.max(cx - xL, xR - cx) + o.margin;
  const poly = footprint(kind, cx - half, cx + half, y0, yMax + o.margin);
  // The surface heights on a grid (seen from the occlusal side: the highest point).
  const r = o.resolution;
  const gx0 = cx - half - r;
  const gy0 = y0 - r;
  const nx = Math.ceil((2 * half + 2 * r) / r) + 1;
  const ny = Math.ceil((yMax + o.margin - y0 + 2 * r) / r) + 1;
  const H = new Float32Array(nx * ny).fill(zTop);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = s * pos[a + 2];
    const bx = pos[b], by = pos[b + 1], bz = s * pos[b + 2];
    const cxp = pos[c], cy = pos[c + 1], cz = s * pos[c + 2];
    if (Math.max(az, bz, cz) <= zTop) continue;
    const det = (by - cy) * (ax - cxp) + (cxp - bx) * (ay - cy);
    if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cxp) - gx0) / r));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cxp) - gx0) / r));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - gy0) / r));
    const j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by, cy) - gy0) / r));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const px = gx0 + i * r;
        const py = gy0 + j * r;
        const l1 = ((by - cy) * (px - cxp) + (cxp - bx) * (py - cy)) / det;
        const l2 = ((cy - ay) * (px - cxp) + (ax - cxp) * (py - cy)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = l1 * az + l2 * bz + l3 * cz;
        if (z > H[j * nx + i]) H[j * nx + i] = z;
      }
  }
  // Cells inside the footprint (all four corners inside).
  const inPt = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) inPt[j * nx + i] = inside(poly, gx0 + i * r, gy0 + j * r) ? 1 : 0;
  const cell = (i: number, j: number) => i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1 && inPt[j * nx + i] && inPt[j * nx + i + 1] && inPt[(j + 1) * nx + i] && inPt[(j + 1) * nx + i + 1];
  // Vertices: top (height H) and bottom (zBottom) for every grid point used by a cell.
  const top = new Int32Array(nx * ny).fill(-1);
  const bot = new Int32Array(nx * ny).fill(-1);
  const P: number[] = [];
  const I: number[] = [];
  const vTop = (i: number, j: number) => {
    const k = j * nx + i;
    if (top[k] < 0) {
      top[k] = P.length / 3;
      P.push(gx0 + i * r, gy0 + j * r, s * H[k]);
    }
    return top[k];
  };
  const vBot = (i: number, j: number) => {
    const k = j * nx + i;
    if (bot[k] < 0) {
      bot[k] = P.length / 3;
      P.push(gx0 + i * r, gy0 + j * r, s * zBottom);
    }
    return bot[k];
  };
  // Faces wound outward for the lower model (z up); the upper one (mirrored) is wound the other way.
  const tri = (a: number, b: number, c: number) => (s === 1 ? I.push(a, b, c) : I.push(a, c, b));
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      if (!cell(i, j)) continue;
      const a = vTop(i, j), b = vTop(i + 1, j), c = vTop(i + 1, j + 1), d = vTop(i, j + 1);
      tri(a, b, c);
      tri(a, c, d);
      const A = vBot(i, j), B = vBot(i + 1, j), C = vBot(i + 1, j + 1), D = vBot(i, j + 1);
      tri(A, C, B);
      tri(A, D, C);
      // Walls where the neighbour cell is outside.
      if (!cell(i, j - 1)) (tri(a, A, B), tri(a, B, b));
      if (!cell(i + 1, j)) (tri(b, B, C), tri(b, C, c));
      if (!cell(i, j + 1)) (tri(c, C, D), tri(c, D, d));
      if (!cell(i - 1, j)) (tri(d, D, A), tri(d, A, a));
    }
  return { positions: new Float32Array(P), indices: new Uint32Array(I) };
}

/** Every edge shared by exactly two faces, once in each direction: a closed, consistently wound solid. */
export function isWatertight(m: Mesh): boolean {
  const edges = new Map<string, number>();
  for (let t = 0; t < m.indices.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = m.indices[t + k];
      const b = m.indices[t + ((k + 1) % 3)];
      const key = `${a},${b}`;
      if (edges.has(key)) return false;
      edges.set(key, 1);
    }
  for (const key of edges.keys()) {
    const [a, b] = key.split(",");
    if (!edges.has(`${b},${a}`)) return false;
  }
  return true;
}

export type StudyModels = {
  upper: Mesh;
  lower: Mesh;
  bite: boolean;
  gap: number;
  report: { upper: { watertight: boolean; triangles: number; size: V3 }; lower: { watertight: boolean; triangles: number; size: V3 } };
};

const sizeOf = (m: Mesh): V3 => {
  const mn: V3 = [Infinity, Infinity, Infinity];
  const mx: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], m.positions[i + k]);
      mx[k] = Math.max(mx[k], m.positions[i + k]);
    }
  return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
};

/** Both study models (in the occlusal frame: the occlusal plane is z = 0, the incisors towards +y). */
export function makeStudyModels(upper: Mesh, lower: Mesh, o: ModelOptions = DEFAULT_MODEL): StudyModels {
  const { frame, bite, gap } = occlusalFrame(upper, lower);
  const up = toFrame(upper, frame);
  const lo = toFrame(lower, frame);
  // One heel line for both (flush backs): behind the last point of either arch.
  let yMin = Infinity;
  for (const p of [up, lo]) for (let i = 1; i < p.length; i += 3) yMin = Math.min(yMin, p[i]);
  const y0 = yMin - 2;
  const U = buildModel(up, upper.indices, "upper", y0, o);
  const L = buildModel(lo, lower.indices, "lower", y0, o);
  return {
    upper: U,
    lower: L,
    bite,
    gap,
    report: {
      upper: { watertight: isWatertight(U), triangles: U.indices.length / 3, size: sizeOf(U) },
      lower: { watertight: isWatertight(L), triangles: L.indices.length / 3, size: sizeOf(L) },
    },
  };
}
