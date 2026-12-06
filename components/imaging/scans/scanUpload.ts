"use client";
// Scans dropped anywhere on a visit: compressed in the worker, then queued for Drive.

import { compressScan } from "@/lib/imaging/mesh/client";
import type { Jaw } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { scanHandler } from "../photos/upload";
import { tr } from "@/lib/imaging/lang";

export type ScanJob = { id: string; visitId: string; name: string; step: string; error?: string };
const STEP_NAMES: Record<string, string> = { read: tr("قراءة الملف"), parse: tr("تحليل الشكل"), weld: tr("دمج النقاط المكررة"), encode: tr("الضغط") };
export const stepName = (s: string) => STEP_NAMES[s] ?? s;

let jobs: ScanJob[] = [];
const listeners = new Set<(j: ScanJob[]) => void>();
const set = (next: ScanJob[]) => {
  jobs = next;
  listeners.forEach((l) => l(jobs));
};
export function onScanJobs(l: (j: ScanJob[]) => void) {
  listeners.add(l);
  l(jobs);
  return () => void listeners.delete(l);
}

export async function uploadScans(files: File[], ctx: PatientContext, app: AppContext, jaws?: Record<string, Jaw>) {
  const visitId = ctx.visit!.id;
  for (const file of files) {
    const id = crypto.randomUUID();
    set([...jobs, { id, visitId, name: file.name, step: "read" }]);
    try {
      if (file.size > 200 * 1024 * 1024) throw new Error("too-big");
      const r = await compressScan(file, (step) => set(jobs.map((j) => (j.id === id ? { ...j, step } : j))));
      const base = file.name.replace(/\.[^.]+$/, "");
      const jaw: Jaw = jaws?.[file.name] ?? r.jaw ?? "other";
      const items = [
        {
          meta: { patientId: ctx.patient.id, visitId, kind: "scan" as const, jaw, name: `${base}.drc`, mime: "application/octet-stream", size: r.drc.byteLength, originalBytes: r.originalBytes, triangles: r.stats.triangles },
          blob: new Blob([r.drc.slice().buffer as ArrayBuffer], { type: "application/octet-stream" }),
        },
      ];
      if (app.me.keepOriginalScans) items.push({ meta: { patientId: ctx.patient.id, visitId, kind: "scan" as const, jaw, name: file.name, mime: "application/octet-stream", size: file.size, originalBytes: undefined as never, triangles: r.stats.triangles, original: true } as never, blob: file });
      await app.queue.add(items);
      set(jobs.filter((j) => j.id !== id));
    } catch (e) {
      set(jobs.map((j) => (j.id === id ? { ...j, error: e instanceof Error && e.message === "too-big" ? tr("الملف أكبر من 200 ميجابايت") : tr("تعذّرت قراءة الملف") } : j)));
      setTimeout(() => set(jobs.filter((j) => j.id !== id)), 8000);
    }
  }
}

scanHandler.current = (files, ctx, app) => uploadScans(files, ctx, app);
