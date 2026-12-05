"use client";

import { autoSort, prepare, type Prepared } from "@/lib/imaging/client/images";
import type { NewFile } from "@/lib/imaging/client/repo";
import type { SlotId, StoredFile } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";

export type Sorted = { name: string; thumb?: Blob; slot: SlotId | null; kind: Prepared["kind"] };

/** Hook for the 3D tab (phase 4): scans dropped anywhere are handed to it (compressed there). */
export const scanHandler: { current?: (files: File[], ctx: PatientContext, app: AppContext) => Promise<void> } = {};

const metaOf = (ctx: PatientContext, p: Prepared, kind: NewFile["kind"], slot: SlotId | null): NewFile => ({
  patientId: ctx.patient.id,
  visitId: ctx.visit!.id,
  kind,
  slot,
  name: p.file.name,
  mime: p.file.type || (/\.png$/i.test(p.file.name) ? "image/png" : "image/jpeg"),
  size: p.file.size,
  width: p.width,
  height: p.height,
});

/** The visit's taken slots (stored files and files still uploading). */
export function takenSlots(ctx: PatientContext, app: AppContext): Set<SlotId> {
  const s = new Set<SlotId>();
  for (const f of ctx.files) if (f.visitId === ctx.visit?.id && f.slot) s.add(f.slot);
  for (const i of app.pending) if (i.meta.visitId === ctx.visit?.id && i.meta.slot) s.add(i.meta.slot);
  return s;
}

/** One file into one slot (a click on the slot, a drop on it, or «استبدال»). */
export async function uploadToSlot(file: File, slot: SlotId, ctx: PatientContext, app: AppContext) {
  const p = await prepare(file);
  if (p.kind !== "photo" && p.kind !== "xray") throw new Error("not-image");
  await app.queue.add([{ meta: metaOf(ctx, p, slot.startsWith("xr_") ? "xray" : "photo", slot), blob: file, thumb: p.thumb }]);
}

/**
 * A batch dropped on the visit («رفع دفعة واحدة»): sorted into slots (X-rays by look, photos in
 * capture order), scans handed to the 3D tab, the rest kept unsorted. Returns what went where.
 */
export async function uploadBatch(files: File[], ctx: PatientContext, app: AppContext, only?: "photo" | "xray"): Promise<Sorted[]> {
  const prepared = await Promise.all(files.map(prepare));
  const scans = prepared.filter((p) => p.kind === "scan").map((p) => p.file);
  if (scans.length && scanHandler.current) await scanHandler.current(scans, ctx, app);
  let images = prepared.filter((p) => p.kind === "photo" || p.kind === "xray");
  if (only === "xray") images = images.map((p) => (p.kind === "photo" ? { ...p, kind: "xray", xray: (p.width ?? 1) / (p.height ?? 1) > 1.7 ? "xr_opg" : "xr_ceph" } : p));
  if (only === "photo") images = images.map((p) => ({ ...p, kind: "photo" }));
  const sorted = autoSort(images, takenSlots(ctx, app));
  const others = prepared.filter((p) => p.kind === "other");
  await app.queue.add([
    ...sorted.map(({ item, slot }) => ({ meta: metaOf(ctx, item, item.kind === "xray" ? "xray" : "photo", slot), blob: item.file, thumb: item.thumb })),
    ...others.map((p) => ({ meta: { ...metaOf(ctx, p, "photo", null), mime: p.file.type || "application/octet-stream" }, blob: p.file })),
  ]);
  return [
    ...sorted.map(({ item, slot }) => ({ name: item.file.name, thumb: item.thumb, slot, kind: item.kind })),
    ...others.map((p) => ({ name: p.file.name, slot: null, kind: p.kind })),
    ...(scanHandler.current ? [] : scans.map((f) => ({ name: f.name, slot: null, kind: "scan" as const }))),
  ];
}

/** Picks files with the system dialog. */
export function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}

export const visitFiles = (ctx: PatientContext): StoredFile[] => ctx.files.filter((f) => f.visitId === ctx.visit?.id);
export const DRAG_TYPE = "application/x-dentera-file";
