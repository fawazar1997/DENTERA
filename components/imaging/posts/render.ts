"use client";
// Drawing a post (before / after, or one photo) on a canvas, in the Dentera identity.

import type { Post, StoredFile } from "@/lib/imaging/types";
import { isEn, tr } from "@/lib/imaging/lang";

export const SIZES: Record<Post["size"], { w: number; h: number; name: string }> = {
  post: { w: 1080, h: 1080, name: tr("منشور 1080×1080") },
  story: { w: 1080, h: 1920, name: tr("ستوري 1080×1920") },
  web: { w: 1600, h: 900, name: tr("موقع 1600×900") },
};
const NAVY = "#141480";
const BONE = "#FCF3E8";
const TEAL = "#0CB8CD";

export type Side = { bitmap: ImageBitmap; file: StoredFile; panX: number; panY: number; zoom: number };
export type Area = { x: number; y: number; w: number; h: number; key: "before" | "after" };

/** Where each photo goes on the canvas (RTL: «قبل» on the right when side by side). */
export function areas(p: Pick<Post, "mode" | "layout" | "size" | "brandFrame" | "doctorLine">): Area[] {
  const { w, h } = SIZES[p.size];
  const pad = p.brandFrame ? Math.round(w * 0.035) : 0;
  const band = p.brandFrame || p.doctorLine ? Math.round(h * (p.size === "story" ? 0.07 : 0.1)) : 0;
  const x0 = pad;
  const y0 = pad;
  const W = w - pad * 2;
  const H = h - pad - (band || pad);
  const gap = Math.round(w * 0.008);
  if (p.mode === "single") return [{ x: x0, y: y0, w: W, h: H, key: "before" }];
  if (p.layout === "stacked")
    return [
      { x: x0, y: y0, w: W, h: (H - gap) / 2, key: "before" },
      { x: x0, y: y0 + (H + gap) / 2, w: W, h: (H - gap) / 2, key: "after" },
    ];
  // Read order: «قبل» on the right in Arabic, "Before" on the left in English.
  const right = x0 + (W + gap) / 2;
  return [
    { x: isEn() ? x0 : right, y: y0, w: (W - gap) / 2, h: H, key: "before" },
    { x: isEn() ? right : x0, y: y0, w: (W - gap) / 2, h: H, key: "after" },
  ];
}

function drawPhoto(ctx: CanvasRenderingContext2D, a: Area, s: Side) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x, a.y, a.w, a.h);
  ctx.clip();
  const rot = ((s.file.rotate ?? 0) / 90) % 2 === 1;
  const iw = rot ? s.bitmap.height : s.bitmap.width;
  const ih = rot ? s.bitmap.width : s.bitmap.height;
  const scale = Math.max(a.w / iw, a.h / ih) * s.zoom;
  ctx.translate(a.x + a.w / 2 + s.panX * a.w, a.y + a.h / 2 + s.panY * a.h);
  ctx.rotate(((s.file.rotate ?? 0) * Math.PI) / 180);
  if (s.file.flip) ctx.scale(-1, 1);
  ctx.drawImage(s.bitmap, (-s.bitmap.width * scale) / 2, (-s.bitmap.height * scale) / 2, s.bitmap.width * scale, s.bitmap.height * scale);
  ctx.restore();
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  ctx.font = `700 ${size}px Almarai, Tahoma, sans-serif`;
  ctx.direction = isEn() ? "ltr" : "rtl";
  const tw = ctx.measureText(text).width;
  const ph = size * 1.7;
  const pw = tw + size * 1.4;
  // `x` is the start corner: the right edge in Arabic, the left edge in English.
  const left = isEn() ? x : x - pw;
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.roundRect(left, y, pw, ph, ph / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + pw / 2, y + ph / 2 + size * 0.05);
}

/** Draws the whole post. `grid`: faint thirds while a photo is being lined up. */
export function drawPost(
  canvas: HTMLCanvasElement,
  p: Pick<Post, "mode" | "layout" | "size" | "brandFrame" | "doctorLine" | "labels">,
  sides: { before?: Side; after?: Side },
  logo: HTMLImageElement | null,
  grid = false
) {
  const { w, h } = SIZES[p.size];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = p.brandFrame ? NAVY : BONE;
  ctx.fillRect(0, 0, w, h);
  const list = areas(p);
  for (const a of list) {
    const s = sides[a.key];
    ctx.fillStyle = "#EAE0D4";
    ctx.fillRect(a.x, a.y, a.w, a.h);
    if (s) drawPhoto(ctx, a, s);
    if (grid) {
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.lineWidth = 2;
      for (const k of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.w * k, a.y);
        ctx.lineTo(a.x + a.w * k, a.y + a.h);
        ctx.moveTo(a.x, a.y + a.h * k);
        ctx.lineTo(a.x + a.w, a.y + a.h * k);
        ctx.stroke();
      }
    }
    if (p.mode === "beforeAfter") pill(ctx, a.key === "before" ? p.labels.before : p.labels.after, isEn() ? a.x + w * 0.025 : a.x + a.w - w * 0.025, a.y + w * 0.025, Math.round(w * 0.03));
  }
  // The bottom band: the Dentera logo and the doctor's line.
  const last = list.reduce((m, a) => Math.max(m, a.y + a.h), 0);
  const band = h - last;
  if (band > 10) {
    if (!p.brandFrame) {
      ctx.fillStyle = BONE;
      ctx.fillRect(0, last, w, band);
    }
    const textColor = p.brandFrame ? BONE : NAVY;
    if (logo && p.brandFrame) {
      const lh = band * 0.5;
      const lw = (logo.width / logo.height) * lh;
      ctx.drawImage(logo, isEn() ? w * 0.96 - lw : w * 0.04, last + (band - lh) / 2, lw, lh);
    }
    if (p.doctorLine) {
      ctx.font = `700 ${Math.round(band * 0.28)}px Almarai, Tahoma, sans-serif`;
      ctx.direction = isEn() ? "ltr" : "rtl";
      ctx.textAlign = isEn() ? "left" : "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textColor;
      ctx.fillText(p.doctorLine, isEn() ? w * 0.04 : w * 0.96, last + band / 2);
    }
    if (p.brandFrame) {
      ctx.fillStyle = TEAL;
      ctx.fillRect(w * 0.04, last + band - 6, w * 0.92, 3);
    }
  }
}
