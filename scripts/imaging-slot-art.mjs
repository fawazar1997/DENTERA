// Draws the empty-slot pictures of Dentera Imaging (public/imaging/slots/<slot>.svg):
// fine grey line art, one stroke style. The teeth are placed by code (arches, rows, a simple
// 3D projection for the intraoral views); the faces and the skull are hand-drawn paths.
// Run: node scripts/imaging-slot-art.mjs
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "public", "imaging", "slots");
const INK = "#9b9b9b";
const r = (n) => Math.round(n * 10) / 10;

function svg(w, h, body, sw = 1.2) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;
}
const P = (d, extra = "") => `<path d="${d}"${extra ? " " + extra : ""}/>`;
const thin = (d) => P(d, 'stroke-width="0.8"');

/** A smooth closed path through points (Catmull-Rom → cubic Bézier). */
function smooth(pts, closed = true) {
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d + (closed ? "Z" : "");
}

// ---------- Arches (occlusal views) ----------

/** Half an arch as a cubic Bézier from the midline (0,0) to the back; returns a sampler by arc length. */
function archCurve(c) {
  const [p0, p1, p2, p3] = c;
  const B = (t) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  };
  const N = 400;
  const pts = [];
  const len = [0];
  for (let i = 0; i <= N; i++) pts.push(B(i / N));
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[N];
  const at = (s) => {
    let i = 1;
    while (i < N && len[i] < s) i++;
    const a = pts[i - 1], b = pts[i];
    const k = (s - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const tan = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(tan[0], tan[1]) || 1;
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], t: [tan[0] / l, tan[1] / l] };
  };
  return { at, total };
}

/** One tooth seen from the occlusal side, in its own frame (u along the arch, v outward). */
function occlusalTooth(kind, w, d) {
  const pts = [];
  const N = 28;
  const ex = kind === "molar" ? 3.2 : kind === "premolar" ? 2.4 : 2.1; // superellipse: squarer molars
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    let u = (w / 2) * Math.sign(c) * Math.abs(c) ** (2 / ex);
    let v = (d / 2) * Math.sign(s) * Math.abs(s) ** (2 / ex);
    if (kind === "incisor") v *= 1 - 0.25 * Math.max(0, -s); // thinner on the tongue side
    pts.push([u, v]);
  }
  const marks = [];
  if (kind === "incisor") marks.push([[-w * 0.36, d * 0.12], [0, d * 0.2], [w * 0.36, d * 0.12]]);
  if (kind === "canine") marks.push([[-w * 0.2, d * 0.05], [0, -d * 0.05], [w * 0.2, d * 0.05]]);
  if (kind === "premolar") marks.push([[-w * 0.08, -d * 0.18], [w * 0.02, 0], [-w * 0.05, d * 0.18]]);
  if (kind === "molar") {
    marks.push([[-w * 0.3, -d * 0.2], [-w * 0.05, -d * 0.02], [w * 0.05, d * 0.25]]);
    marks.push([[-w * 0.05, -d * 0.02], [w * 0.28, -d * 0.12]]);
    marks.push([[-w * 0.05, -d * 0.02], [-w * 0.3, d * 0.2]]);
  }
  return { pts, marks };
}

function occlusal(upper) {
  // Mesiodistal / buccolingual sizes from the midline back (central → second molar).
  const teeth = upper
    ? [["incisor", 8.6, 7], ["incisor", 6.6, 6.2], ["canine", 7.6, 8], ["premolar", 7, 9], ["premolar", 6.6, 9], ["molar", 10.2, 11], ["molar", 9.4, 10.8]]
    : [["incisor", 5.4, 5.8], ["incisor", 5.9, 6.2], ["canine", 6.9, 7.4], ["premolar", 7, 7.8], ["premolar", 7.2, 8.2], ["molar", 11, 10.4], ["molar", 10.4, 10.2]];
  const gap = 0.7;
  const total = teeth.reduce((s, t) => s + t[1] + gap, 0);
  const curve = archCurve(upper ? [[0, 0], [19, 0], [34, 12], [38, 74]] : [[0, 0], [17, 0], [32, 10], [37, 70]]);
  const k = total / curve.total;
  const scale = (p) => [p[0] * k, p[1] * k];
  let body = "";
  const inner = [];
  const box = [];
  for (const side of [1, -1]) {
    let s = gap / 2;
    teeth.forEach(([kind, w, d]) => {
      const { p, t } = curve.at((s + w / 2) / k);
      s += w + gap;
      const [cx, cy] = scale(p);
      const tu = [t[0] * side, t[1]];
      // The outward normal: away from the arch centre.
      let nv = [t[1] * side, -t[0]];
      if (nv[1] > 0.05 && Math.abs(cx) < 8) nv = [-nv[0], -nv[1]];
      if (cx * side * nv[0] < 0 && Math.abs(cx) > 8) nv = [-nv[0], -nv[1]];
      const X = (u, v) => {
        const q = [side * cx + tu[0] * u + nv[0] * v, cy + tu[1] * u + nv[1] * v];
        box.push(q);
        return q;
      };
      const shape = occlusalTooth(kind, w, d);
      body += P(smooth(shape.pts.map(([u, v]) => X(u, v))), 'fill="#fff"');
      for (const m of shape.marks) body += thin(smooth(m.map(([u, v]) => X(u, v)), false));
      inner.push({ side, s, p: X(0, -d / 2 - 2.2) });
    });
  }
  // Palate (upper) or the tongue space (lower): a line just inside the teeth.
  const right = inner.filter((q) => q.side === 1).map((q) => q.p);
  const left = inner.filter((q) => q.side === -1).map((q) => q.p);
  const line = [...left.reverse(), ...right];
  body = P(smooth(line, false)) + body;
  if (upper) {
    // A few rugae behind the incisors and the midline raphe.
    body += thin("M-9 15c3-2 6 0 9-1.5M0 13.5c3 1.5 6-.5 9 1.5M-11 21c3-1.5 6 .5 9-1M2 20c3 1 6-1 9 .5M0 13v34");
  } else {
    body += thin("M-19 50c3-9 8-16 16-21M19 50c-3-9-8-16-16-21M0 30v12");
  }
  // Fit: centred, incisors at the top for the upper arch, at the bottom for the lower one.
  const xs = box.map((q) => q[0]), ys = box.map((q) => q[1]);
  const pad = 3;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad, minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
  const W = maxX - minX, H = maxY - minY;
  const g = upper ? `translate(${r(-minX)} ${r(-minY)})` : `translate(${r(-minX)} ${r(maxY)}) scale(1 -1)`;
  return svg(r(W), r(H), `<g transform="${g}">${body}</g>`, 0.8);
}

// ---------- Intraoral views: the arches projected from the front or the side ----------

function intraoral(yawDeg) {
  const a = (yawDeg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const arch = (upper) => {
    const teeth = upper
      ? [["i", 8.6, 10.6], ["i", 6.6, 9.2], ["c", 7.6, 10.4], ["p", 7, 8.4], ["p", 6.6, 7.8], ["m", 10.2, 7.2], ["m", 9.4, 6.6]]
      : [["i", 5.4, 8.8], ["i", 5.9, 8.8], ["c", 6.9, 10], ["p", 7, 8.4], ["p", 7.2, 8], ["m", 11, 7.4], ["m", 10.4, 7]];
    const gap = 0.4;
    const total = teeth.reduce((s, t) => s + t[1] + gap, 0);
    const curve = archCurve(upper ? [[0, 0], [19, 0], [34, 12], [38, 74]] : [[0, 0], [17, 0], [32, 10], [37, 70]]);
    const k = total / curve.total;
    const out = [];
    for (const side of [1, -1]) {
      let s = gap / 2;
      teeth.forEach(([kind, w, h], idx) => {
        const { p, t } = curve.at((s + w / 2) / k);
        s += w + gap;
        const x = side * p[0] * k;
        const z = p[1] * k + (upper ? 0 : 2.2); // lower arch sits a little behind
        const tx = t[0] * side, tz = t[1];
        // Camera turned by the yaw: screen x and depth.
        const X = x * ca + z * sa;
        const depth = -x * sa + z * ca;
        const vis = Math.abs(tx * ca + tz * sa); // how much of the facial width faces us
        // Facing: outward normal · towards camera.
        const nx = tz * side * (side > 0 ? 1 : 1), nz = -Math.abs(tx);
        const nxs = side * Math.abs(t[1]);
        const face = -(-nxs * sa + nz * ca);
        if (face < 0.05) return;
        const sc = 1 - depth * 0.0045;
        out.push({ kind, X, depth, ww: Math.max(1.4, w * vis) * sc, h: h * sc, idx, sc, upper });
      });
    }
    return out.sort((p, q) => q.depth - p.depth);
  };
  const occ = (q) => (q.upper ? 1.6 : 0) + q.depth * 0.03 + (q.upper && q.kind === "i" && q.idx === 1 ? -0.6 : 0);
  const toothPath = (q) => {
    const { X, ww, h, upper, kind } = q;
    const y0 = occ(q);
    const dir = upper ? -1 : 1; // the crown grows up (upper) or down (lower) from the bite
    const half = ww / 2;
    const neck = half * 0.78;
    const yc = y0 + dir * h; // cervical
    const zen = yc + dir * h * 0.12; // gingival zenith
    const bulge = y0 + dir * h * 0.35;
    const tip = kind === "c" ? 1.6 : kind === "i" ? 0.25 : 0.8;
    const pts = [
      [X - neck, yc],
      [X - half, bulge],
      [X - half * 0.85, y0 - dir * 0.2],
      [X, y0 - dir * tip],
      [X + half * 0.85, y0 - dir * 0.2],
      [X + half, bulge],
      [X + neck, yc],
    ];
    let d = smooth(pts, false);
    d += `Q${r(X)} ${r(zen + dir * h * 0.15)} ${r(X - neck)} ${r(yc)}Z`;
    return d;
  };
  const U = arch(true), L = arch(false);
  const xs = [...U, ...L].map((q) => [q.X - q.ww / 2, q.X + q.ww / 2]).flat();
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const gum = (list, upper) => {
    const dir = upper ? -1 : 1;
    const sorted = [...list].sort((p, q) => p.X - q.X);
    const top = sorted.map((q) => [q.X, occ(q) + dir * (q.h + 5.5 * q.sc)]);
    const first = sorted[0], last = sorted[sorted.length - 1];
    const pts = [[first.X - first.ww / 2 - 1.5, occ(first) + dir * 1], ...top, [last.X + last.ww / 2 + 1.5, occ(last) + dir * 1]];
    return P(smooth(pts, false) + "Z", 'fill="#fff"');
  };
  let body = gum(L, false);
  for (const q of L) body += P(toothPath(q), 'fill="#fff"');
  body += gum(U, true);
  for (const q of U) body += P(toothPath(q), 'fill="#fff"');
  const W = maxX - minX + 12;
  return svg(r(W), 44, `<g transform="translate(${r(-minX + 6)} 23)">${body}</g>`, 0.75);
}

// ---------- OPG ----------

function opg() {
  // [kind, width, crown height, root length] from the midline back, for one quadrant.
  const quad = [["i", 9, 13, 19], ["i", 7.8, 12, 17], ["c", 8.8, 13, 23], ["p", 8.6, 11, 17], ["p", 8.4, 11, 17], ["m", 12.4, 10, 15], ["m", 11.6, 9.6, 14], ["m", 10.6, 9, 12]];
  const cx = 130;
  let body = "";
  for (const upper of [true, false]) {
    for (const side of [1, -1]) {
      let x = cx + side * 0.6;
      quad.forEach(([kind, w, crown, root], i) => {
        const ww = w * (upper ? 1 : i < 2 ? 0.8 : i === 5 || i === 6 ? 1.05 : 1);
        const mid = x + (side * ww) / 2;
        x += side * (ww + 0.9);
        const dx = mid - cx;
        const dir = upper ? -1 : 1;
        const yOcc = 80 - (dx * dx) / 2600 + dir * 0.9; // a slight smile curve
        const tilt = (dx / 80) * 2.4 * (upper ? -1 : 1);
        const half = ww / 2;
        const yc = yOcc + dir * crown;
        const cusp = kind === "m" || kind === "p";
        const edge = cusp
          ? [[mid - half * 0.92, yOcc + dir * 1.6], [mid - half * 0.5, yOcc - dir * 0.2], [mid, yOcc + dir * 1], [mid + half * 0.5, yOcc - dir * 0.2], [mid + half * 0.92, yOcc + dir * 1.6]]
          : kind === "c"
            ? [[mid - half * 0.92, yOcc + dir * 2.2], [mid, yOcc - dir * 0.6], [mid + half * 0.92, yOcc + dir * 2.2]]
            : [[mid - half * 0.94, yOcc + dir * 0.9], [mid, yOcc], [mid + half * 0.94, yOcc + dir * 0.9]];
        const neck = half * 0.78;
        const crownPts = [[mid - neck + tilt, yc], [mid - half, yOcc + dir * crown * 0.5], ...edge, [mid + half, yOcc + dir * crown * 0.5], [mid + neck + tilt, yc]];
        body += P(smooth(crownPts, false) + `Q${r(mid + tilt)} ${r(yc + dir * 2.4)} ${r(mid - neck + tilt)} ${r(yc)}`, 'fill="#fff"');
        // The pulp: a thin line down the middle of the root.
        const apex = yc + dir * root;
        const rootPath = (x0, x1, ax) => smooth([[x0, yc], [(x0 * 0.6 + ax * 0.4) , (yc * 0.45 + apex * 0.55)], [ax, apex], [(x1 * 0.6 + ax * 0.4), (yc * 0.45 + apex * 0.55)], [x1, yc]], false);
        if (kind === "m") {
          const sp = upper ? 0.62 : 0.58;
          body += P(rootPath(mid - neck + tilt, mid - half * 0.08 + tilt, mid - half * sp + tilt * 2.6));
          body += P(rootPath(mid + half * 0.08 + tilt, mid + neck + tilt, mid + half * sp + tilt * 2.6));
        } else {
          body += P(rootPath(mid - neck + tilt, mid + neck + tilt, mid + tilt * 3));
          body += thin(`M${r(mid + tilt)} ${r(yc + dir * 1)}L${r(mid + tilt * 2.6)} ${r(apex - dir * 4)}`);
        }
      });
    }
  }
  // Mandible: condyles, sigmoid notches, coronoids, rami, angles and the lower border.
  const half = (s) => {
    const X = (x) => (s > 0 ? x : 260 - x);
    return `M${X(130)} 134C${X(160)} 134 ${X(196)} 130 ${X(214)} 118C${X(226)} 110 ${X(230)} 98 ${X(231)} 84C${X(232)} 66 ${X(232)} 52 ${X(234)} 42` +
      `C${X(236)} 36 ${X(240)} 33 ${X(238)} 27C${X(236)} 21 ${X(226)} 20 ${X(224)} 26C${X(222)} 30 ${X(222)} 33 ${X(218)} 34C${X(212)} 35 ${X(208)} 30 ${X(204)} 29` +
      `C${X(200)} 34 ${X(199)} 44 ${X(200)} 60` + // coronoid down the front of the ramus
      `M${X(216)} 100C${X(208)} 112 ${X(190)} 120 ${X(130)} 122`; // the inner cortex
  };
  const maxilla =
    // Nasal cavity with the septum, the maxillary sinuses, the hard palate and the zygomatic arches.
    "M118 44C112 36 112 22 118 14C122 9 126 8 130 8S138 9 142 14C148 22 148 36 142 44M130 9V44" +
    "M70 44C66 34 72 24 84 22C96 20 108 26 110 38M190 44C194 34 188 24 176 22C164 20 152 26 150 38" +
    "M60 48C84 44 108 42 130 42S176 44 200 48" +
    "M26 30C40 24 56 24 68 30M234 30C220 24 204 24 192 30";
  body = P(half(1)) + P(half(-1)) + P(maxilla, 'stroke-width="0.9"') + body;
  return svg(260, 138, body, 1);
}

// ---------- Faces ----------
// Drawn at twice the scale (240 × 292) for detail: a main line, a fine line, and small filled shapes.

const fine = (d) => P(d, 'stroke-width="1.45"');
const fillG = (d) => P(d, `fill="${INK}" stroke-width="0.6"`);
/** Mirrors a path across the face's centre line (x = 120). Only absolute M/C/L/S/Q commands. */
const mirror = (d) => d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${r(240 - Number(x))} ${y}`);

function face(mouth) {
  const smile = mouth === "smile";
  const sides = (d) => d + mirror(d);
  const outline = sides("M70 114C66 142 68 170 74 194C78 210 86 224 98 234C106 240 113 244 120 244");
  const hair =
    "M70 122C63 100 62 80 67 64C71 50 80 40 92 32C99 27 107 24 116 22C121 18 128 16 136 18C141 16 148 17 153 20C163 24 172 32 177 42C184 54 185 68 183 84C182 100 179 112 171 122" + // outer mass with a quiff
    "M71 116C72 101 76 89 84 81C92 75 101 72.6 110 73.4C116 70.4 124 68.6 132 70C144 70.4 156 74.4 163 82C168 90 170 102 170 116"; // hairline
  const strands =
    "M96 74C100 57 111 43 127 34M108 72C113 57 125 46 141 39M121 69.6C127 57 139 48 155 44M137 70.4C145 60.6 157 56 170 55.6M151 73.4C159 68.4 169 68.4 177 72" + // swept back from the part
    "M93 75C86 69 80 61 77 51M86 81C79 77 73 70 69.4 62M100 72.6C101 60 105 48 112 38M128 34C133 26 141 22 151 21.4M116 22.6C122 27 126 31 128 34" + // the part and the quiff
    "M162 82C170 80 176 82 180 86M71 116L72 135M169 116L168 135";
  const ear = sides("M70 132C62 121 53 125 53 138C53 151 58 163 64 169C67 172 71 171 72 167");
  const earIn = sides("M66 137C60 136 59 145 61 153M63 148C65 152 67 154 70 154");
  const brows = sides("M107 122C100 116 88 114 78 119C88 117.5 98 120 107 125.5Z");
  const lowerLid = smile ? "M84 138.6C90 140.2 100 140.2 106 136.2" : "M84 138C90 142 100 142 106 137";
  const eye = sides("M82 137C86 130 96 128 108 134" + lowerLid + "M106 134.6L109.4 132.6");
  const crease = sides("M83 131.5C88 125.6 98 124.8 107 129.6");
  const irises =
    `<circle cx="95.4" cy="135.6" r="4.6"/><circle cx="144.6" cy="135.6" r="4.6"/>` +
    `<circle cx="95.4" cy="135.6" r="1.9" fill="${INK}"/><circle cx="144.6" cy="135.6" r="1.9" fill="${INK}"/>` +
    `<circle cx="97" cy="134" r="1" fill="#fff" stroke="none"/><circle cx="146.2" cy="134" r="1" fill="#fff" stroke="none"/>`;
  const nose =
    "M113.4 177C116 179.6 124 179.6 126.6 177" + // the tip
    sides("M113.4 177C109 177.6 106.6 174.4 108 171C108.8 169.4 110.4 168.6 111.8 168.6"); // the wings
  const noseFine = "M114 140C115 152 114 162 112 169" + sides("M115.4 178.2C116.8 177.2 118 177.6 118.8 178.6");
  const philtrum = "M117.6 186.4L117 192.4M122.4 186.4L123 192.4";
  const lips = smile
    ? "M98 197C110 200 130 200 142 197C137 208 129 213 120 213C111 213 103 208 98 197Z" + // open smile
      "M101 198.8C111 201.6 129 201.6 139 198.8C136 204 129 206.6 120 206.6C111 206.6 104 204 101 198.8Z" // upper teeth
    : "M100 200C106 196 112 194 116 195C118 196 119 197 120 197C121 197 122 196 124 195C128 194 134 196 140 200" + // upper lip
      "M99 200.6C106 202.2 114 202.6 120 202.2C126 202.6 134 202.2 141 200.6" + // the line between the lips
      "M104 205C110 210 130 210 136 205";
  const lipsFine = smile
    ? "M98 196.4C105 192 113 190.6 120 192C127 190.6 135 192 142 196.4M107.4 199.8V204.4M113.8 200.6V205.8M120 200.8V206.2M126.2 200.6V205.8M132.6 199.8V204.4" +
      sides("M105 177C99 184 96 190 96.6 196") + sides("M88 141.4C92 144 98 144 102 142") + "M112 228C116 230 124 230 128 228"
    : sides("M99 200.6L97 199.4") + "M112 226C116 228 124 228 128 226";
  const shadow = smile ? "M110 217.6C116 220.4 124 220.4 130 217.6C124 219 116 219 110 217.6Z" : "M110 212C116 214.6 124 214.6 130 212C124 213.2 116 213.2 110 212Z";
  const neck = sides("M88 229C90 246 90 262 86 278C76 284 64 288 52 291");
  const neckFine = "M116 258C119 262 121 262 124 258" + sides("M96 252C100 262 106 272 112 282");
  return svg(
    240,
    292,
    P(outline) + P(hair) + fine(strands) + P(ear) + fine(earIn) + fillG(brows) + P(eye) + fine(crease) + irises + P(nose) + fine(noseFine) + fine(philtrum) + P(lips) + fine(lipsFine) + fillG(shadow) + P(neck) + fine(neckFine),
    2.7
  );
}

function profile() {
  const outline =
    "M150 60C160 76 166 94 166 112C166 118 168 122 166 126C165 128 164 129 164 130C170 140 178 149 185 157C188 161 186 166 182 167C179 168 176 168 174 169" + // forehead → nose
    "C177 174 178 178 177 182C175 184 173 186 171 187C174 189 176 192 175 195C173 199 169 201 168 204C171 209 174 214 173 220C172 228 166 233 158 235" + // lips → chin
    "C152 236 148 239 147 245C146 252 148 258 151 263C152 270 152 280 152 292"; // throat
  const back = "M150 60C140 40 118 30 94 34C70 38 56 56 54 80C52 100 58 116 66 130C72 140 76 156 77 172C78 200 77 222 74 240C66 256 54 270 40 282";
  const hair = "M150 60C140 68 130 72 120 74C116 86 114 100 112 112C112 118 113 122 115 127M58 110C62 118 64 124 66 130M64 102C70 112 74 118 78 124";
  const strands = "M146 52C128 50 110 54 96 64M130 42C114 44 100 52 90 62M110 36C96 40 84 50 76 62M150 62C134 62 120 66 108 74M86 40C72 52 64 68 62 84M120 75C108 84 100 96 96 110M140 48C124 46 108 48 94 56M100 34C86 38 74 48 68 60M134 68C122 70 112 76 104 86M70 70C66 82 66 94 70 104";
  const ear = "M98 128C108 122 118 128 118 142C118 156 112 166 104 172C100 175 96 174 96 170C96 166 99 164 100 160";
  const earFine = "M104 134C111 134 113 144 110 152M98 148C101 148 102 152 100 154M103 142C106 146 106 152 103 156";
  const eye = "M146 136C150 132 156 132 160 136M147 139C151 141 156 141 159 138M160 136L163.4 134.4";
  const eyeFine = "M146 132C150 128 156 128 160 131M174 164C176 161.4 179.4 161.4 180.4 164M171 159C167 163 169 168.6 174.6 169M171 187L164 188M139 152C143 158 149 161 155 161M171 205C168 207 166 207 164 206";
  const iris = `<ellipse cx="156.6" cy="137" rx="1.7" ry="2.8" fill="${INK}"/>`;
  const brow = "M144 124C150 119 160 118 166 121C160 121 152 123 145 127.4Z";
  const jaw = "M157 234C140 228 124 214 112 192C108 184 106 178 104 174";
  const neckFine = "M110 184C120 210 133 236 146 262M150 258C152 262 152 266 150 270";
  return svg(240, 292, P(outline) + P(back) + P(hair) + fine(strands) + P(ear) + fine(earFine) + P(eye) + fine(eyeFine) + iris + fillG(brow) + fine(jaw) + fine(neckFine), 2.7);
}

// ---------- Zoomed smile ----------

function smileZoom() {
  // Upper teeth along the smile: white crowns between the gum line and a curved biting edge.
  const widths = [6, 7.4, 8.8, 9.6, 12, 12, 9.6, 8.8, 7.4, 6];
  const total = widths.reduce((a, b) => a + b, 0);
  let x = 80 - total / 2;
  const gumY = (u) => 46.5 + (u * u) / 380;
  const edgeY = (u) => 61 - (u * u) / 230;
  let teeth = "";
  widths.forEach((w) => {
    const x0 = x, x1 = x + w, m = x + w / 2;
    x += w;
    const u0 = x0 - 80, u1 = x1 - 80, um = m - 80;
    teeth += P(
      `M${r(x0)} ${r(gumY(u0))}L${r(x0 + 0.3)} ${r(edgeY(u0) - 1.6)}Q${r(x0 + 0.6)} ${r(edgeY(um))} ${r(m)} ${r(edgeY(um))}Q${r(x1 - 0.6)} ${r(edgeY(um))} ${r(x1 - 0.3)} ${r(edgeY(u1) - 1.6)}L${r(x1)} ${r(gumY(u1))}Q${r(m)} ${r(gumY(um) - 3)} ${r(x0)} ${r(gumY(u0))}Z`,
      'fill="#fff" stroke-width="0.9"'
    );
  });
  const lips =
    "M24 52C38 41 54 35 68 35C72 35 76 37.4 80 37.4S88 35 92 35C106 35 122 41 136 52" + // upper lip
    "M29 52C44 45.4 62 42.4 80 42.4S116 45.4 131 52" + // its inner edge (over the gum)
    "M29 52C42 62 60 66.4 80 66.4S118 62 131 52" + // lower lip inner edge
    "M24 52C36 70 56 80 80 80S124 70 136 52" + // lower lip
    "M24 52C22.6 52.4 21.6 53.6 21.6 55M136 52C137.4 52.4 138.4 53.6 138.4 55";
  const nose = "M64 21C66 15.4 72 14.6 75 19M85 19C88 14.6 94 15.4 96 21M74.4 23.4C77 25.4 83 25.4 85.6 23.4M77 26.4C76.4 29 76.6 31.4 77.6 33.6M83 26.4C83.6 29 83.4 31.4 82.4 33.6";
  const folds = "M16 34C11 41 11 50 14 57M144 34C149 41 149 50 146 57M68 89C76 92 84 92 92 89";
  return svg(160, 96, P(lips) + teeth + P(nose) + P(folds), 1.25);
}

// ---------- Lateral ceph (skull facing right, with the neck) ----------

function ceph() {
  const cranium =
    "M125 80C130 64 129 46 119 32C106 15 84 9 62 12C38 16 21 31 15 52C11 70 17 88 32 100"; // nasion → forehead → vertex → occiput
  const profile =
    "M125 80C128 84 132 89 134 94C132 96 130 97 128 97" + // nasal bone
    "M128 97C125 101 125 106 127 109C130 110 133 110 136 110C133 112 130 114 130 117C130 120 131 123 132 126"; // aperture → ANS → A point → upper incisor
  const orbit = "M102 76C104 70 112 68 117 71C121 74 121 81 117 85C113 88 106 88 103 85C101 83 101 79 102 76Z";
  const zygoma = "M98 98C104 92 113 92 118 96C120 99 119 103 116 104M64 100C76 97 90 96 100 98";
  const ear = '<ellipse cx="62" cy="103" rx="3.8" ry="3.4"/>';
  const mastoid = "M54 108C52 113 53 118 57 120C59 117 60 113 59 109";
  let teeth = "";
  const row = [[93, 7.4], [100.6, 7.4], [107.6, 6.4], [113.8, 5.8], [119.4, 5.4]];
  for (const [x, w] of row) teeth += `M${x - w / 2} 121.5C${x - w / 2 - 0.6} 124 ${x - w / 2 + 0.2} 127 ${x} 127.6C${x + w / 2 - 0.2} 127 ${x + w / 2 + 0.6} 124 ${x + w / 2} 121.5`;
  for (const [x, w] of row) teeth += `M${x - w / 2 - 1.2} 135C${x - w / 2 - 1.8} 132 ${x - w / 2 - 1} 129 ${x - 1.2} 128.4C${x + w / 2 - 1.4} 129 ${x + w / 2 - 0.6} 132 ${x + w / 2 - 1.2} 135`;
  const incisors = "M124 120C126 123 128 127 131 131C132 132.6 130 133.6 128.6 132.6C126 129 124 125 122.6 121.6M125 136C126 133 128 130.6 130 129.6C131 130 131.4 131 131 132C130 134 129 136 128 137.6";
  const alveoli = "M88 121C100 120 114 120 124 120M86 136C98 137 112 137 126 137";
  const mandible =
    "M65 106C70 104 75 107 76 112C78 120 78 130 77 140C76 148 80 154 88 158C100 164 118 166 128 162C133 160 135 154 134 148C133 144 130 141 130 138" + // condyle → ramus → angle → lower border → chin → B point
    "M76 112C79 116 82 117 85 115C87 112 88 108 89 105C92 112 93 120 92 128"; // sigmoid notch → coronoid → front of the ramus
  const spine =
    "M56 122C61 120 68 120 72 122C73 124 73 126 71 127C66 128 60 128 56 126C55 125 55 123 56 122Z" + // atlas
    "M40 120C45 120 51 121 56 123" +
    [131, 143, 155, 167]
      .map((y) => `M60 ${y}C64.5 ${y - 1} 69.5 ${y - 1} 74 ${y}C75 ${y + 3} 75 ${y + 6.4} 74 ${y + 9}C69.5 ${y + 10} 64.5 ${y + 10} 60 ${y + 9}C59 ${y + 6} 59 ${y + 3} 60 ${y}ZM60 ${y + 3}C54 ${y + 3} 48 ${y + 4.4} 43 ${y + 7}C41.6 ${y + 8} 42 ${y + 9.4} 44 ${y + 9.4}C49 ${y + 9.4} 54 ${y + 8} 60 ${y + 6.6}`)
      .join("");
  const neck = "M34 106C28 128 24 154 22 182M104 164C100 172 99 180 100 186";
  return svg(146, 188, P(cranium) + P(profile) + P(orbit) + P(zygoma) + ear + P(mastoid) + P(alveoli) + P(teeth) + P(incisors) + P(mandible) + P(spine) + P(neck), 1.1);
}

fs.mkdirSync(OUT, { recursive: true });
const files = {
  ex_front: face("closed"),
  ex_smile: face("smile"),
  ex_profile: profile(),
  occ_upper: occlusal(true),
  smile_zoom: smileZoom(),
  occ_lower: occlusal(false),
  in_right: intraoral(-38),
  in_front: intraoral(0),
  in_left: intraoral(38),
  xr_opg: opg(),
  xr_ceph: ceph(),
};
for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(OUT, `${k}.svg`), v);
console.log(`wrote ${Object.keys(files).length} drawings to ${path.relative(process.cwd(), OUT)}`);
