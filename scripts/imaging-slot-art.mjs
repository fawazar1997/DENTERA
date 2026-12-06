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

function face(mouth) {
  const head =
    "M34 58C33 74 34 90 38 101C43 113 51 121 60 123C69 121 77 113 82 101C86 90 87 74 86 58" + // temples → jaw → chin
    "M34 66C28 46 33 27 48 20C58 15 72 15 82 21C92 28 93 46 86 66" + // hair outline
    "M35 57C36 45 42 37 52 35C60 38 70 37 78 33C83 38 85 46 85 57" + // hairline
    "M52 35C58 29 66 25 76 24M66 17C71 22 72 28 70 35M80 23C84 28 85 33 84 40"; // strands
  const ears = "M34 68C29 64 26 69 27 76C28 83 31 87 35 87M86 68C91 64 94 69 93 76C92 83 89 87 85 87M30 72C31 75 31 78 32 80M90 72C89 75 89 78 88 80";
  const brows = "M40 61C44 58 49 58 53 59.5M67 59.5C71 58 76 58 80 61";
  const eyes = "M41 68C44 64.6 50 64.6 53 68C50 70.4 44 70.4 41 68ZM67 68C70 64.6 76 64.6 79 68C76 70.4 70 70.4 67 68Z";
  const irises = '<circle cx="47" cy="67.6" r="1.8"/><circle cx="73" cy="67.6" r="1.8"/>';
  const nose = "M57.6 70C57.6 77 55.4 81 54.4 84C55.4 86.6 58 87 60 86.2C62 87 64.6 86.6 65.6 84M54.4 84C53 84.2 52.6 85.6 53.6 86.4M65.6 84C67 84.2 67.4 85.6 66.4 86.4";
  const neck = "M45 115C46 124 45 133 42 142M75 115C74 124 75 133 78 142";
  const lips =
    mouth === "smile"
      ? "M47 96C53 100.4 67 100.4 73 96C70.4 104 65.4 107.4 60 107.4S49.6 104 47 96Z" + // open smile
        "M48.6 97.2C54 99.8 66 99.8 71.4 97.2C70 100.6 66 102.2 60 102.2S50 100.6 48.6 97.2Z" + // the upper teeth
        "M54.6 99.2V101.6M60 99.7V102.2M65.4 99.2V101.6M44.6 90C46 92.6 46.6 94.6 47 96M75.4 90C74 92.6 73.4 94.6 73 96"
      : "M50.6 97C54 95.4 57 95.4 60 96.2C63 95.4 66 95.4 69.4 97M51.6 97.2C56 98.6 64 98.6 68.4 97.2M53.6 100.6C57.6 102.4 62.4 102.4 66.4 100.6";
  return svg(120, 146, P(head) + P(ears, 'stroke-width="1.1"') + P(brows) + P(eyes) + irises + P(nose) + P(lips) + P(neck), 1.25);
}

function profile() {
  const outline =
    "M74 30C79 36 81 44 81 52C81 56 83 58 83.5 61C86.5 66 91.5 71 95 76C94 79 90 81 86 81C87 83 87.6 85.4 87.6 87.4C86.6 88.6 85.6 89.4 84.6 90C86.4 91 87.2 92.8 86.4 94.8C84.8 96.8 83 97.8 82.8 99.6C84.6 102.6 86.2 105.6 85.4 108.8C84 112.8 80 114.8 75 115.8C72 116.8 70.4 118.8 70.4 122.8C70.4 130.8 72.4 137.8 74.4 144.8"; // forehead → nose → lips → chin → throat
  const back = "M74 30C69 20 57 14 45 17C33 20 27 32 27 46C27 56 30 64 34 70C38 80 40 92 40 104C40 116 38 130 36 145";
  const hair = "M74 30C68 34 62 36 56 36C52 42 50 50 50 59M44 21C49 26 53 31 56 36M60 18C63 24 63 30 59 35";
  const ear = "M47 66C52 62 58 65 57 72C57 78 54 82 51 84C48 85 46 83 47 80M50 69C53 68 54.6 72 52.6 75";
  const details = "M71 59C75 57 79 57 82 58M73 65.4C75 64 77.4 64 79.4 65.4M74 67.6C75.8 68.2 77.4 68.2 79 67.4M89 79.4C90 78.6 91 78.8 91.4 79.8M84.6 90L81 90.4M80 114C70 112 61 104 56 91";
  return svg(120, 146, P(outline) + P(back) + P(hair) + P(ear, 'stroke-width="1.1"') + P(details), 1.25);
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
