"use client";

import { patientDoctor } from "@/lib/imaging/client/doctors";
import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { decode } from "@/lib/imaging/client/images";
import { RepoError } from "@/lib/imaging/client/repo";
import { BRANCH_NAMES, SLOT_NAMES, STATUS_NAMES, VISIT_TYPE_NAMES, visitLabel, showDate, today, type SlotId, type StoredFile, type Visit } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { errorText, Modal, useToast } from "../ui";
import { fullBlob } from "../photos/thumbs";
import { isEn, tr } from "@/lib/imaging/lang";

// A4 at 150 dpi; Arabic is drawn by the browser on canvas (correct shaping), then each page goes
// into the PDF as an image.
const W = 1240;
const H = 1754;
const NAVY = "#141480";
const BONE = "#FCF3E8";
const LINE = "#EAE0D4";
const FONT = "Almarai, Tahoma, sans-serif";
// The pages read from the right in Arabic and from the left in English.
const X = (x: number) => (isEn() ? W - x : x);
const START = () => (isEn() ? "left" : "right") as CanvasTextAlign;
const END = () => (isEn() ? "right" : "left") as CanvasTextAlign;
const DIR = () => (isEn() ? "ltr" : "rtl") as CanvasDirection;

type Bitmaps = Record<string, ImageBitmap>;

function photo(ctx: CanvasRenderingContext2D, f: StoredFile | undefined, bm: ImageBitmap | undefined, x: number, y: number, w: number, h: number, label: string) {
  ctx.save();
  ctx.fillStyle = "#F4EBE0";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.clip();
  if (f && bm) {
    const rot = ((f.rotate ?? 0) / 90) % 2 === 1;
    const iw = rot ? bm.height : bm.width;
    const ih = rot ? bm.width : bm.height;
    const s = Math.max(w / iw, h / ih);
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(((f.rotate ?? 0) * Math.PI) / 180);
    if (f.flip) ctx.scale(-1, 1);
    ctx.drawImage(bm, (-bm.width * s) / 2, (-bm.height * s) / 2, bm.width * s, bm.height * s);
  } else {
    ctx.fillStyle = "#B8AEA1";
    ctx.font = `400 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tr("لا توجد صورة"), x + w / 2, y + h / 2);
  }
  ctx.restore();
  ctx.fillStyle = "#292C87";
  ctx.font = `700 20px ${FONT}`;
  ctx.direction = DIR();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(label, x + w / 2, y + h + 8);
}

function page(n: number, total: number, doctor: string, logo: HTMLImageElement | null, title: string): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  // Header band.
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, 150);
  ctx.direction = DIR();
  ctx.fillStyle = BONE;
  ctx.font = `800 44px ${FONT}`;
  ctx.textAlign = START();
  ctx.textBaseline = "middle";
  ctx.fillText(title, X(W - 70), 75);
  if (logo) {
    const lh = 70;
    const lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, isEn() ? W - 70 - lw : 70, 40, lw, lh);
  }
  ctx.fillStyle = "#0CB8CD";
  ctx.fillRect(0, 150, W, 6);
  // Footer.
  ctx.fillStyle = LINE;
  ctx.fillRect(70, H - 90, W - 140, 2);
  ctx.fillStyle = "#7D7CAE";
  ctx.font = `400 20px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = START();
  ctx.fillText(tr("{0} · عيادات دنتيرا", doctor), X(W - 70), H - 55);
  ctx.textAlign = END();
  ctx.direction = "ltr";
  ctx.fillText(`${n}/${total} · ${showDate(today())}`, X(70), H - 55);
  ctx.direction = DIR();
  return { canvas, ctx };
}

/** The pages of a visit's case report. */
async function buildPages(pc: PatientContext, visit: Visit, bitmaps: Bitmaps, logo: HTMLImageElement | null): Promise<HTMLCanvasElement[]> {
  const files = pc.files.filter((f) => f.visitId === visit.id);
  const bySlot = (s: SlotId) => files.find((f) => f.slot === s);
  const p = pc.patient;
  const hasX = Boolean(bySlot("xr_opg") || bySlot("xr_ceph"));
  const total = hasX ? 2 : 1;
  const title = tr("دنتيرا – تقرير الحالة");
  const doctor = patientDoctor(p);
  const p1 = page(1, total, doctor, logo, title);
  const c = p1.ctx;
  // Patient details: two columns, then the visit on a full-width row. Every value is kept inside its
  // box (the font shrinks, then the text is cut with «…»), in either language.
  const info: [string, string][] = [
    [tr("الاسم"), p.name],
    [tr("رقم الملف"), p.fileNo],
    [tr("الطبيب"), doctor],
    [tr("الفرع"), BRANCH_NAMES[p.branch]],
    [tr("الحالة"), STATUS_NAMES[p.status]],
  ];
  if (p.caseType) info.push([tr("نوع الحالة"), tr(p.caseType)]);
  const visitLine = `${visitLabel(visit.label)} · ${VISIT_TYPE_NAMES[visit.type]} · ${showDate(visit.date)}`;
  const rows = Math.ceil(info.length / 2) + 1;
  const boxL = 70, boxR = W - 70, keyW = 150, pad = 30, colGap = 30;
  c.fillStyle = "#F8F1E8";
  c.beginPath();
  c.roundRect(boxL, 190, boxR - boxL, 60 + rows * 46, 16);
  c.fill();
  /** Draws a value from `start` (the reading side) within `max` pixels. */
  const fit = (v: string, start: number, y: number, max: number) => {
    let size = 24;
    c.font = `700 ${size}px ${FONT}`;
    while (size > 16 && c.measureText(v).width > max) c.font = `700 ${--size}px ${FONT}`;
    let t = v;
    if (c.measureText(t).width > max) {
      while (t.length > 1 && c.measureText(t + "…").width > max) t = t.slice(0, -1);
      t = t.trimEnd() + "…";
    }
    c.fillText(t, start, y - 2 + (24 - size) / 2);
  };
  const half = (boxR - boxL - 2 * pad - colGap) / 2;
  const item = (k: string, v: string, col: number, row: number, span = false) => {
    // Columns from the reading side: in English the first column is on the left.
    const colStart = col === 0 ? boxL + pad : boxL + pad + half + colGap;
    const keyX = isEn() ? colStart : W - colStart;
    const valueStart = isEn() ? colStart + keyW : W - colStart - keyW;
    const max = (span ? boxR - boxL - 2 * pad : half) - keyW;
    const y = 225 + row * 46;
    c.textAlign = START();
    c.textBaseline = "top";
    c.fillStyle = "#7D7CAE";
    c.font = `400 20px ${FONT}`;
    c.fillText(k, keyX, y);
    c.fillStyle = NAVY;
    fit(v, valueStart, y, max);
  };
  info.forEach(([k, v], i) => item(k, v, i % 2, Math.floor(i / 2)));
  item(tr("الزيارة"), visitLine, 0, rows - 1, true);
  const sec = (t: string, y: number) => {
    c.fillStyle = NAVY;
    c.font = `800 28px ${FONT}`;
    c.textAlign = START();
    c.textBaseline = "top";
    c.fillText(t, X(W - 70), y);
  };
  const row = (slots: SlotId[], y: number, h: number) => {
    const gap = 24;
    const n = slots.length;
    const w = (W - 140 - gap * (n - 1)) / n;
    // Right to left, as read.
    slots.forEach((s, i) => {
      const f = bySlot(s);
      photo(c, f, f ? bitmaps[f.id] : undefined, isEn() ? 70 + i * (w + gap) : W - 70 - (i + 1) * w - i * gap, y, w, h, SLOT_NAMES[s]);
    });
  };
  let y = 260 + rows * 46 + 30;
  sec(tr("الصور الخارجية"), y);
  row(["ex_front", "ex_smile", "ex_profile"], y + 50, 330);
  y += 50 + 330 + 50;
  sec(tr("الصور داخل الفم"), y);
  row(["in_right", "in_front", "in_left"], y + 50, 250);
  y += 50 + 250 + 46;
  row(["occ_upper", "occ_lower"], y, 280);
  const pages = [p1.canvas];
  if (hasX) {
    const p2 = page(2, total, doctor, logo, title);
    const c2 = p2.ctx;
    c2.fillStyle = NAVY;
    c2.font = `800 28px ${FONT}`;
    c2.textAlign = START();
    c2.textBaseline = "top";
    c2.fillText(tr("الأشعة"), X(W - 70), 200);
    const opg = bySlot("xr_opg");
    const ceph = bySlot("xr_ceph");
    photo(c2, opg, opg ? bitmaps[opg.id] : undefined, 70, 250, W - 140, 560, SLOT_NAMES.xr_opg);
    photo(c2, ceph, ceph ? bitmaps[ceph.id] : undefined, 70 + (W - 140) * 0.15, 880, (W - 140) * 0.7, 700, SLOT_NAMES.xr_ceph);
    pages.push(p2.canvas);
  }
  return pages;
}

/** «تقرير PDF»: the visit's report, previewed page by page before download (and kept in Drive). */
export function ReportModal({ ctx, app, onClose }: { ctx: PatientContext; app: AppContext; onClose: () => void }) {
  const toast = useToast();
  const [visitId, setVisitId] = useState(ctx.visit?.id ?? ctx.visits[ctx.visits.length - 1]?.id);
  const [pages, setPages] = useState<string[] | null>(null);
  const [canvases, setCanvases] = useState<HTMLCanvasElement[]>([]);
  const [busy, setBusy] = useState(false);
  const visit = ctx.visits.find((v) => v.id === visitId);

  useEffect(() => {
    let alive = true;
    setPages(null);
    if (!visit) return;
    (async () => {
      await document.fonts?.load(`700 24px Almarai`).catch(() => undefined);
      const logo = await new Promise<HTMLImageElement | null>((res) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => res(null);
        img.src = "/brand/dentera-logo-bone.png";
      });
      const wanted = ctx.files.filter((f) => f.visitId === visit.id && f.slot && /^image\//.test(f.mime));
      const bitmaps: Bitmaps = {};
      await Promise.all(
        wanted.map(async (f) => {
          try {
            bitmaps[f.id] = await decode(await fullBlob(app.repo, f));
          } catch {
            // Shown as missing.
          }
        })
      );
      const cs = await buildPages(ctx, visit, bitmaps, logo);
      if (!alive) return;
      setCanvases(cs);
      setPages(cs.map((c) => c.toDataURL("image/jpeg", 0.85)));
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitId]);

  const download = async () => {
    if (!visit || !canvases.length) return;
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      canvases.forEach((c, i) => {
        if (i) pdf.addPage();
        pdf.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
      });
      const name = tr("تقرير-{0}-{1}.pdf", ctx.patient.fileNo, visit.date);
      const blob = pdf.output("blob");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      // Also kept in the visit's «تقارير» folder.
      const meta = { patientId: ctx.patient.id, visitId: visit.id, kind: "report" as const, name, mime: "application/pdf", size: blob.size };
      await app.queue.add([{ meta, blob }]);
      toast(tr("نُزّل التقرير، وجارٍ حفظه في ملف المريض."));
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={tr("تقرير الحالة PDF")}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="im-btn" onClick={onClose}>
            {tr("إغلاق")}
          </button>
          <button className="im-btn im-btn-primary" disabled={!pages || busy} onClick={() => void download()}>
            <Download className="h-4 w-4" />
            {busy ? tr("جارٍ التجهيز…") : tr("تنزيل PDF")}
          </button>
        </>
      }
    >
      <label className="im-label mb-3">
        {tr("الزيارة")}
        <select className="im-input mt-1" value={visitId} onChange={(e) => setVisitId(e.target.value)}>
          {ctx.visits.map((v) => (
            <option key={v.id} value={v.id}>
              {visitLabel(v.label)} · {showDate(v.date)}
            </option>
          ))}
        </select>
      </label>
      {!pages ? (
        <p className="im-muted flex items-center justify-center gap-2 py-16 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          {tr("جارٍ تجهيز الصفحات…")}
        </p>
      ) : (
        <div className="space-y-4">
          {pages.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={src} alt={tr("صفحة {0}", i + 1)} className="mx-auto w-full max-w-2xl rounded-lg shadow" style={{ border: "1px solid var(--im-line)" }} />
          ))}
        </div>
      )}
    </Modal>
  );
}
