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
const OPG =
  "M10 34c8-6 18-8 28-6 8 2 14 2 22 0s14-2 22 0c10-2 20 0 28 6M12 36c-2 20 4 40 18 50 8 6 18 9 30 9s22-3 30-9c14-10 20-30 18-50" +
  `${teethRow(24, 96, 52, 10, 12, true)} ${teethRow(28, 92, 62, 9, 12, false)}` +
  "M24 52c0-6-1-10-3-14M96 52c0-6 1-10 3-14M30 62c0 8 1 14 4 20M90 62c0 8-1 14-4 20";
const CEPH =
  "M78 14c-28 0-48 18-50 42-1 12 3 22 10 30l-1 10 8 4 2 12h10l6-8c8 2 15 1 21-2M78 14c18 1 30 14 31 30 0 6-1 11-3 15l6 9-6 3 2 9-5 3c-1 6-6 9-12 9" +
  "M84 46a6 5 0 1 0 12 0a6 5 0 1 0-12 0M60 80c4 2 10 3 16 2M44 62c3-6 9-9 15-8M38 96c4 4 10 6 16 6M48 102v14M56 104v12";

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
