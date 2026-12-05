// Outline drawings of each expected view, shown in an empty slot (one consistent line style).
import type { SlotId } from "@/lib/imaging/types";

const f = (n: number) => n.toFixed(1);

/** One tooth seen from the occlusal side: an ellipse with a small groove. */
function toothTop(cx: number, cy: number, rx: number, ry: number, ang: number, molar: boolean): string {
  const rot = (x: number, y: number) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [cx + x * c - y * s, cy + x * s + y * c];
  };
  const pts = Array.from({ length: 20 }, (_, i) => {
    const t = (i / 20) * Math.PI * 2;
    return rot(rx * Math.cos(t), ry * Math.sin(t));
  });
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}` + pts.slice(1).map(([x, y]) => `L${f(x)} ${f(y)}`).join("") + "Z";
  if (molar) {
    const [a, b] = [rot(-rx * 0.5, 0), rot(rx * 0.5, 0)];
    const [c, e] = [rot(0, -ry * 0.5), rot(0, ry * 0.5)];
    d += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}M${f(c[0])} ${f(c[1])}L${f(e[0])} ${f(e[1])}`;
  }
  return d;
}

/** A dental arch from above: 14 teeth, incisors up (upper jaw) or down (lower jaw). */
function arch(incisorsUp: boolean): string {
  const out: string[] = [];
  const sizes = [4.2, 3.8, 4.4, 4.6, 4.8, 6.2, 6.4];
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const t = 0.06 + i * 0.135;
      const ang = (Math.PI / 2) * t;
      const x = 60 + side * 34 * Math.sin(ang);
      const yOff = 46 * (1 - Math.cos(ang));
      const y = incisorsUp ? 22 + yOff * 1.55 : 98 - yOff * 1.55;
      const rx = sizes[i];
      out.push(toothTop(x, y, rx, rx * 0.85, side * ang * (incisorsUp ? 1 : -1), i >= 3));
    }
  // The palate / tongue line.
  out.push(incisorsUp ? "M44 104c2-30 6-52 16-58c10 6 14 28 16 58" : "M44 16c2 30 6 52 16 58c10-6 14-28 16-58");
  return out.join(" ");
}

/** A row of front teeth (crowns) between x0 and x1, upper (down-pointing) or lower. */
function teethRow(x0: number, x1: number, y: number, h: number, n: number, upper: boolean, persp = 0): string {
  const out: string[] = [];
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const k = 1 + persp * ((i - n / 2) / n);
    const tw = w * k;
    const x = x0 + w * i;
    const hh = h * (i === 0 || i === n - 1 ? 0.8 : 1);
    const dir = upper ? 1 : -1;
    out.push(`M${f(x + 0.6)} ${f(y)}c0 ${f(dir * hh * 0.7)} ${f(tw * 0.15)} ${f(dir * hh)} ${f(tw * 0.45)} ${f(dir * hh)}s${f(tw * 0.45)} ${f(-dir * hh * 0.3)} ${f(tw * 0.45)} ${f(-dir * hh)}`);
  }
  return out.join(" ");
}

const gum = (x0: number, x1: number, y: number, n: number, upper: boolean) => {
  const w = (x1 - x0) / n;
  let d = `M${x0} ${y}`;
  for (let i = 0; i < n; i++) d += `q${f(w / 2)} ${upper ? -4 : 4} ${f(w)} 0`;
  return d;
};

const FACE_FRONT =
  "M60 16c-17 0-29 12-29 31 0 9 1 16 4 23 4 14 13 26 25 26s21-12 25-26c3-7 4-14 4-23 0-19-12-31-29-31z" + // head
  "M31 47c-1-15 9-28 20-30 10-2 23 1 30 8 4 4 7 12 8 20M31 46c4-8 12-12 22-12" + // hair
  "M31 50c-4 0-5 8-1 11M89 50c4 0 5 8 1 11" + // ears
  "M44 46c4-2 8-2 11 0M65 46c3-2 7-2 11 0" + // brows
  "M46 53c2-1.5 5-1.5 7 0M67 53c2-1.5 5-1.5 7 0" + // eyes
  "M60 55v12c-2 2-4 3-5 3M57 71c2 1 4 1 6 0" + // nose
  "M48 104c0 6 2 12 2 16M72 104c0 6-2 12-2 16"; // neck
const FACE_MOUTH = "M52 80c5 2 11 2 16 0";
const FACE_SMILE = "M49 78c6 7 16 7 22 0c-6 2-16 2-22 0zM51 79.5h18";
const PROFILE =
  "M72 18c-16-2-30 8-32 26-1 7 0 13 2 18l-2 8c3 1 5 2 5 4l-2 6c2 2 3 3 3 5-1 3-1 6 2 8 6 3 13 3 18 1l2 10M72 18c12 2 22 12 23 26 1 12-3 22-9 28-3 3-4 9-3 14l5 32" +
  "M40 44c2-14 14-24 30-24M58 52c2-1 5-1 7 0M50 46c3-1 6-1 9 0" +
  "M76 52c-3 0-4 6-1 9 2 2 4 0 4-3";
const SMILE_ZOOM = `M16 60c10-14 26-20 44-20s34 6 44 20c-10 16-26 24-44 24S26 76 16 60z M22 60c12-6 26-8 38-8s26 2 38 8c-12 8-26 12-38 12S34 68 22 60z ${teethRow(30, 90, 54, 10, 8, true)} ${teethRow(36, 84, 70, 7, 8, false)}`;
const INTRA = (shift: number, persp: number) =>
  `M10 40c20-10 80-10 100 0M10 82c20 10 80 10 100 0 ${gum(16 + shift, 104 + shift, 44, 7, true)} ${teethRow(16 + shift, 104 + shift, 44, 15, 7, true, persp)} ${gum(18 + shift, 102 + shift, 78, 7, false)} ${teethRow(18 + shift, 102 + shift, 78, 14, 7, false, persp)}`;
/** A panoramic: both jaws with condyles and coronoids, the nasal floor, and two rows of teeth with roots. */
const OPG = (() => {
  const out: string[] = [
    "M8 44C4 56 6 70 13 80C24 93 42 99 60 99s36-6 47-19c7-10 9-24 5-36", // mandible (ramus to ramus)
    "M8 44c2-6 6-9 10-8M112 44c-2-6-6-9-10-8", // condyles
    "M18 52c3-5 5-9 4-14M102 52c-3-5-5-9-4-14", // coronoids / sigmoid notches
    "M14 40C26 32 44 29 60 30s34 2 46 10", // the maxilla and zygomatic arches
    "M48 32c2-6 22-6 24 0M60 25v8", // nasal floor and septum
    "M24 84c10 7 22 10 36 10s26-3 36-10", // inferior border / canal
  ];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const w = 68 / n;
    const x = 26 + i * w;
    const c = x + w / 2;
    const dy = Math.abs(i - (n - 1) / 2) * 0.7; // the curve of the occlusal plane
    const up = 52 - dy;
    const lo = 55 - dy;
    // Upper tooth: crown, then a tapered root up.
    out.push(`M${f(x + 0.6)} ${f(up)}c0-4 1-6 ${f(w / 2 - 0.6)}-6s${f(w / 2 - 0.6)} 2 ${f(w / 2 - 0.6)} 6z M${f(x + 1.4)} ${f(up - 5)}l${f(w / 2 - 1.4)}-11l${f(w / 2 - 1.4)} 11`);
    // Lower tooth: crown, then a tapered root down.
    out.push(`M${f(x + 0.8)} ${f(lo)}c0 4 1 6 ${f(w / 2 - 0.8)} 6s${f(w / 2 - 0.8)}-2 ${f(w / 2 - 0.8)}-6z M${f(x + 1.6)} ${f(lo + 5)}l${f(w / 2 - 1.6)} 12l${f(w / 2 - 1.6)}-12`);
    void c;
  }
  return out.join(" ");
})();

/** A lateral cephalogram: the skull facing right, with orbit, nasal bone, teeth, mandible and neck. */
const CEPH = [
  "M34 86C20 74 15 52 22 36C30 18 50 9 70 11c16 2 27 12 29 25c1 5 0 9-2 12c-1 2 0 4 2 6", // cranium to nasion
  "M99 54l6 10-3 1", // nasal bone and anterior nasal spine
  "M102 65c1 3 0 5-2 6", // maxilla front
  "M90 46a7 6 0 1 0-14 0a7 6 0 1 0 14 0", // orbit
  "M74 56c6 3 14 3 22 0", // zygoma / orbital floor
  "M58 62a3 3 0 1 0-6 0a3 3 0 1 0 6 0", // ear canal (porion)
  "M34 86c6-4 12-8 20-10c4 4 4 8 2 12", // skull base and mastoid
  // upper teeth (crowns) along the maxilla
  "M100 71c-1 3-2 5-3 6M96 72c0 3-1 4-2 5M92 73v4M88 73v4M84 73v4M80 72v4M77 71v4M100 71H76",
  // lower teeth
  "M97 80c-1-2-2-3-2-4M93 80v-3M89 80v-3M85 80v-3M81 80v-3M78 79v-3M97 80H77",
  // mandible: chin, menton, lower border, gonial angle, ramus, condyle, coronoid
  "M97 80c2 4 2 9 0 13c-2 4-6 5-10 5c-8 0-16-2-22-4c-3-1-5-4-5-8c0-8 0-16 1-22c0-3 1-5 3-6M64 58c2 2 2 4 0 6M66 70c3-4 7-6 10-5",
  // cervical vertebrae (C2–C4) and their spines
  "M44 90h11v7H44zM43 101h12v7H43zM42 112h12v7H42zM44 93l-8-2M43 104l-8 0M42 115l-8 1",
].join(" ");

const ART: Record<SlotId, string> = {
  ex_front: `${FACE_FRONT} ${FACE_MOUTH}`,
  ex_smile: `${FACE_FRONT} ${FACE_SMILE}`,
  ex_profile: PROFILE,
  occ_upper: arch(true),
  smile_zoom: SMILE_ZOOM,
  occ_lower: arch(false),
  in_right: INTRA(-6, 0.6),
  in_front: INTRA(0, 0),
  in_left: INTRA(6, -0.6),
  xr_opg: OPG,
  xr_ceph: CEPH,
};

export function SlotArt({ slot, className = "" }: { slot: SlotId; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ART[slot]} />
    </svg>
  );
}

/** The skull drawing of the analysis tab's empty state. */
export function SkullArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={CEPH} />
    </svg>
  );
}
