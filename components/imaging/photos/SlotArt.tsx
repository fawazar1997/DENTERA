// Outline drawings of each expected view, shown in an empty slot (one consistent line style).
import type { SlotId } from "@/lib/imaging/types";

const face = "M60 18c-20 0-33 15-33 36 0 23 14 44 33 44s33-21 33-44c0-21-13-36-33-36z";
const shoulders = "M30 118c4-12 16-18 30-18s26 6 30 18";
const teethRow = (y: number, h: number, n = 8, x0 = 22, w = 76) =>
  Array.from({ length: n }, (_, i) => `M${x0 + (w / n) * i + 1} ${y}h${w / n - 2}v${h}h-${w / n - 2}z`).join(" ");
const arch = (up: boolean) => {
  const d = up
    ? "M22 30c0 40 14 70 38 70s38-30 38-70"
    : "M22 92c0-40 14-70 38-70s38 30 38 70";
  const teeth = Array.from({ length: 12 }, (_, i) => {
    const t = (i + 0.5) / 12;
    const ang = Math.PI * t;
    const cx = 60 - 34 * Math.cos(ang);
    const cy = up ? 34 + 58 * Math.sin(ang) : 88 - 58 * Math.sin(ang);
    return `M${cx.toFixed(1)} ${cy.toFixed(1)}m-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`;
  }).join(" ");
  return `${d} ${teeth}`;
};

const ART: Record<SlotId, string> = {
  ex_front: `${face} ${shoulders} M47 50h8 M65 50h8 M60 54v14l-4 3 M52 82c5 3 11 3 16 0`,
  ex_smile: `${face} ${shoulders} M47 50h8 M65 50h8 M60 54v14l-4 3 M48 78c6 10 18 10 24 0z M50 80h20`,
  ex_profile: "M70 18c-18 0-30 12-32 30l-8 14 8 4-2 8 4 4-2 8c2 8 8 12 16 12l4 0v24 M70 18c14 0 24 12 24 30 0 14-6 24-14 30 M58 50h6 M40 84h8",
  occ_upper: arch(false),
  smile_zoom: `M20 62c14-18 66-18 80 0-14 22-66 22-80 0z ${teethRow(55, 10, 8, 28, 64)}`,
  occ_lower: arch(true),
  in_right: `M14 40c24-10 68-10 92 0v40c-24 10-68 10-92 0z ${teethRow(46, 14, 6, 30, 70)} ${teethRow(62, 14, 6, 26, 70)}`,
  in_front: `M14 40c24-10 68-10 92 0v40c-24 10-68 10-92 0z ${teethRow(46, 14, 8, 20, 80)} ${teethRow(62, 13, 8, 24, 72)}`,
  in_left: `M14 40c24-10 68-10 92 0v40c-24 10-68 10-92 0z ${teethRow(46, 14, 6, 20, 70)} ${teethRow(62, 14, 6, 24, 70)}`,
  xr_opg: "M8 30h104v60H8z M18 46c10 24 30 34 42 34s32-10 42-34 M22 62c8 14 24 22 38 22s30-8 38-22 M30 52v10 M40 56v12 M50 58v12 M60 58v12 M70 58v12 M80 56v12 M90 52v10",
  xr_ceph: "M78 14c-30 0-50 20-50 46 0 14 6 24 14 30l-2 12 10 6 8-6c6 2 12 2 18 0 M78 14c18 0 30 14 30 32 0 10-4 18-10 24l4 10-8 4 2 10-8 4c-4 6-10 8-16 8 M50 50c4-4 10-4 14 0 M84 42h8",
};

export function SlotArt({ slot, className = "" }: { slot: SlotId; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ART[slot]} />
    </svg>
  );
}

/** The skull drawing of the analysis tab's empty state. */
export function SkullArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M62 12c-28 0-46 18-46 44 0 14 6 26 16 32v14h10v-8h8v8h10v-8h8v8h8V88c12-6 18-18 18-32 0-26-18-44-46-44z M40 56a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M70 56a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M60 66l-4 10h8z" />
    </svg>
  );
}
