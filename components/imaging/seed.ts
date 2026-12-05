"use client";
// «بيانات تجريبية» (local sample record only, never on the live site): two sample patients with
// drawn placeholder photos and X-rays labelled «صورة تجريبية», and a generated pair of arch scans.

import { compressScan } from "@/lib/imaging/mesh/client";
import { toBinaryStl } from "@/lib/imaging/mesh/core";
import { sampleArch } from "@/lib/imaging/mesh/sampleArch";
import { resized } from "@/lib/imaging/client/images";
import type { Repo } from "@/lib/imaging/client/repo";
import type { UploadQueue } from "@/lib/imaging/client/uploads";
import { PHOTO_SLOTS, SLOT_NAMES, today, type Patient, type SlotId, type Visit } from "@/lib/imaging/types";

async function placeholder(slot: SlotId, hue: number): Promise<{ blob: Blob; thumb: Blob; w: number; h: number }> {
  const xray = slot.startsWith("xr_");
  const [w, h] = slot === "xr_opg" ? [2000, 1000] : slot === "xr_ceph" ? [1000, 1250] : [1200, 900];
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = xray ? "#111" : `hsl(${hue} 45% 72%)`;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = xray ? "#9a9a9a" : `hsl(${hue} 40% 52%)`;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w / 3, h / 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.direction = "rtl";
  ctx.font = `700 ${Math.round(h / 12)}px Almarai, Tahoma, sans-serif`;
  ctx.fillText(SLOT_NAMES[slot], w / 2, h / 2);
  ctx.font = `400 ${Math.round(h / 20)}px Almarai, Tahoma, sans-serif`;
  ctx.fillText("صورة تجريبية", w / 2, h / 2 + h / 9);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  const bmp = await createImageBitmap(blob);
  const thumb = await resized(bmp);
  bmp.close();
  return { blob, thumb, w, h };
}

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10);

export async function createSampleData(repo: Repo, queue: UploadQueue, onStep: (s: string) => void) {
  const now = today();
  const mk = async (p: Partial<Patient>) =>
    repo.createPatient({ id: crypto.randomUUID(), fileNo: "", name: "", doctor: "د. تجربة", branch: "abha", status: "registration", statusSince: now, createdAt: "", updatedAt: "", ...p } as Patient);
  const visit = async (patientId: string, v: Partial<Visit>) => repo.createVisit({ id: crypto.randomUUID(), patientId, date: now, type: "records", label: "قبل العلاج", createdAt: "", ...v } as Visit);
  const photos = async (patientId: string, visitId: string, slots: SlotId[], hue: number) => {
    const items = [];
    for (const s of slots) {
      const ph = await placeholder(s, hue + slots.indexOf(s) * 9);
      items.push({ meta: { patientId, visitId, kind: s.startsWith("xr_") ? ("xray" as const) : ("photo" as const), slot: s, name: `sample-${s}.jpg`, mime: "image/jpeg", size: ph.blob.size, width: ph.w, height: ph.h }, blob: ph.blob, thumb: ph.thumb });
    }
    await queue.add(items);
  };
  onStep("المريض الأول");
  const a = await mk({ fileNo: "90001", name: "مريض تجريبي أول", gender: "f", status: "active", caseType: "الصنف الثاني — هيكلي" });
  const v1 = await visit(a.id, { date: addDays(now, -420), type: "records", label: "قبل العلاج" });
  const v2 = await visit(a.id, { date: now, type: "debond", label: "بعد العلاج" });
  const all = [...PHOTO_SLOTS.map((s) => s.id), "xr_opg", "xr_ceph"] as SlotId[];
  await photos(a.id, v1.id, all, 10);
  await photos(a.id, v2.id, all, 200);
  onStep("المسح ثلاثي الأبعاد");
  for (const jaw of ["upper", "lower"] as const) {
    const stl = toBinaryStl(sampleArch(jaw, { segments: 400, across: 60 }));
    const file = new File([stl.slice().buffer as ArrayBuffer], `${jaw === "upper" ? "UpperJaw" : "LowerJaw"}.stl`, { type: "model/stl" });
    const r = await compressScan(file);
    await queue.add([
      {
        meta: { patientId: a.id, visitId: v1.id, kind: "scan", jaw, name: `${jaw === "upper" ? "UpperJaw" : "LowerJaw"}.drc`, mime: "application/octet-stream", size: r.drc.byteLength, originalBytes: r.originalBytes, triangles: r.stats.triangles },
        blob: new Blob([r.drc.slice().buffer as ArrayBuffer]),
      },
    ]);
  }
  onStep("المريض الثاني");
  const b = await mk({ fileNo: "90002", name: "مريض تجريبي ثاني", gender: "m", branch: "khamis" });
  const v3 = await visit(b.id, { type: "consultation", label: "استشارة" });
  await photos(b.id, v3.id, ["ex_front", "ex_smile", "ex_profile"], 120);
}
