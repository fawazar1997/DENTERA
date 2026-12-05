"use client";
// Images in the browser: decoding (EXIF orientation respected), thumbnails, and the automatic
// sorting of a batch of files into the visit's slots.

import type { SlotId, StoredFile } from "../types";

export const SCAN_EXT = /\.(stl|ply|obj)$/i;
export const isImage = (f: File) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|tiff?|gif)$/i.test(f.name);

export async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

/** A JPEG of at most `max` px on the long side. */
export async function resized(bitmap: ImageBitmap, max = 400, quality = 0.82): Promise<Blob> {
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  return c.convertToBlob({ type: "image/jpeg", quality });
}

/** Mean saturation ((max − min) / 255) of the image at 64×64: X-rays are almost grey. */
export function meanSaturation(bitmap: ImageBitmap): number {
  const c = new OffscreenCanvas(64, 64);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, 64, 64);
  const d = ctx.getImageData(0, 0, 64, 64).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
  return sum / (d.length / 4);
}

/** The photo capture order the clinic uses (bulk sorting fills empty slots in this order). */
export const CAPTURE_ORDER: SlotId[] = ["ex_front", "ex_smile", "ex_profile", "smile_zoom", "in_right", "in_front", "in_left", "occ_upper", "occ_lower"];

export type Prepared = { file: File; kind: "photo" | "xray" | "scan" | "other"; xray?: "xr_opg" | "xr_ceph"; width?: number; height?: number; thumb?: Blob; taken?: number };

/**
 * Looks at one file: a scan by its extension; an image is an X-ray when nearly grey (saturation
 * under 0.06), a wide one (aspect > 1.7) being the panoramic. Replaceable by a trained model later.
 */
export async function prepare(file: File): Promise<Prepared> {
  if (SCAN_EXT.test(file.name)) return { file, kind: "scan" };
  if (!isImage(file)) return { file, kind: "other" };
  try {
    const bitmap = await decode(file);
    const sat = meanSaturation(bitmap);
    const thumb = await resized(bitmap);
    const out: Prepared = { file, kind: sat < 0.06 ? "xray" : "photo", width: bitmap.width, height: bitmap.height, thumb };
    if (out.kind === "xray") out.xray = bitmap.width / bitmap.height > 1.7 ? "xr_opg" : "xr_ceph";
    bitmap.close();
    try {
      const exifr = (await import("exifr")).default;
      const exif = (await exifr.parse(file, ["DateTimeOriginal"]).catch(() => null)) as { DateTimeOriginal?: Date } | null;
      if (exif?.DateTimeOriginal instanceof Date) out.taken = exif.DateTimeOriginal.getTime();
    } catch {
      // No EXIF: sorted by name.
    }
    return out;
  } catch {
    return { file, kind: "other" };
  }
}

/** The pluggable classifier the spec names: a slot for X-rays, null for a colour photo. */
export async function classifyImage(file: File): Promise<SlotId | null> {
  const p = await prepare(file);
  return p.kind === "xray" ? p.xray ?? null : null;
}

/**
 * Bulk sorting: X-rays to the panoramic / ceph slot (if free); colour photos fill the empty photo
 * slots in capture order, ordered by the time taken (EXIF) or else by name; the rest unsorted.
 */
export function autoSort(items: Prepared[], taken: Set<SlotId>): { item: Prepared; slot: SlotId | null }[] {
  const used = new Set(taken);
  const out: { item: Prepared; slot: SlotId | null }[] = [];
  for (const it of items.filter((i) => i.kind === "xray")) {
    const slot = it.xray && !used.has(it.xray) ? it.xray : null;
    if (slot) used.add(slot);
    out.push({ item: it, slot });
  }
  const photos = items
    .filter((i) => i.kind === "photo")
    .sort((a, b) => (a.taken && b.taken ? a.taken - b.taken : a.file.name.localeCompare(b.file.name, undefined, { numeric: true })));
  const free = CAPTURE_ORDER.filter((s) => !used.has(s));
  photos.forEach((it, i) => out.push({ item: it, slot: free[i] ?? null }));
  return out;
}

/** CSS transform for a file's rotate / flip. */
export const transformOf = (f: Pick<StoredFile, "rotate" | "flip">) => `rotate(${f.rotate ?? 0}deg)${f.flip ? " scaleX(-1)" : ""}`;
