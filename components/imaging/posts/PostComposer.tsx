"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Columns2, Download, ImageIcon, Rows2 } from "lucide-react";
import { decode } from "@/lib/imaging/client/images";
import { RepoError } from "@/lib/imaging/client/repo";
import { PHOTO_SLOTS, today, VISIT_TYPE_NAMES, visitLabel, type Post, type StoredFile } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { errorText, useToast } from "../ui";
import { fullBlob, useThumb } from "../photos/thumbs";
import { areas, drawPost, SIZES, type Side } from "./render";

type Pick = NonNullable<Post["before"]>;
import { POSTS_CHANGED } from "./events";
import { tr } from "@/lib/imaging/lang";

/** «إنشاء منشور»: a two-step wizard (المحتوى ← التصدير) with a live preview. */
export function PostComposer({ ctx, app, post, onClose }: { ctx: PatientContext; app: AppContext; post?: Post; onClose: () => void }) {
  const toast = useToast();
  const photos = (visitId: string) => ctx.files.filter((f) => f.visitId === visitId && f.kind === "photo" && /^image\//.test(f.mime));
  const firstVisit = ctx.visits[0];
  const lastVisit = ctx.visits[ctx.visits.length - 1];
  // Default: first visit → last visit, the same slot in both.
  const defaults = useMemo(() => {
    void ctx.files.length;
    const a = firstVisit ? photos(firstVisit.id) : [];
    const b = lastVisit ? photos(lastVisit.id) : [];
    const slot = PHOTO_SLOTS.map((s) => s.id).find((s) => a.some((f) => f.slot === s) && b.some((f) => f.slot === s));
    const fa = (slot && a.find((f) => f.slot === slot)) || a[0];
    const fb = (slot && b.find((f) => f.slot === slot)) || b[0];
    const pick = (visitId: string | undefined, f?: StoredFile): Pick | undefined => (visitId && f ? { visitId, fileId: f.id, panX: 0, panY: 0, zoom: 1 } : undefined);
    return { before: pick(firstVisit?.id, fa), after: firstVisit?.id === lastVisit?.id ? undefined : pick(lastVisit?.id, fb) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.files]);
  const [p, setP] = useState<Post>(
    post ?? {
      id: crypto.randomUUID(),
      patientId: ctx.patient.id,
      mode: "beforeAfter",
      layout: "sideBySide",
      size: "post",
      before: defaults.before,
      after: defaults.after,
      labels: { before: tr("قبل"), after: tr("بعد") },
      doctorLine: ctx.patient.doctor,
      brandFrame: true,
      createdAt: "",
      updatedAt: "",
    }
  );
  const [step, setStep] = useState<1 | 2>(1);
  // Files that arrive after opening (an upload just finished) fill the defaults still missing.
  useEffect(() => {
    if (post) return;
    setP((x) => ({ ...x, before: x.before ?? defaults.before, after: x.after ?? defaults.after }));
  }, [defaults, post]);
  const [visitFor, setVisitFor] = useState({ before: p.before?.visitId ?? firstVisit?.id, after: p.after?.visitId ?? lastVisit?.id });
  const [bitmaps, setBitmaps] = useState<Record<string, ImageBitmap>>({});
  const [consent, setConsent] = useState(Boolean(ctx.patient.consentAt));
  const [format, setFormat] = useState<"png" | "jpeg">("png");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const logo = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ key: "before" | "after"; x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = "/brand/dentera-logo-bone.png";
    img.onload = () => {
      logo.current = img;
      setBitmaps((b) => ({ ...b }));
    };
    void document.fonts?.load("700 40px Almarai");
  }, []);
  // Full images of the chosen photos.
  useEffect(() => {
    for (const k of ["before", "after"] as const) {
      const id = p[k]?.fileId;
      const f = id && ctx.files.find((x) => x.id === id);
      if (f && !bitmaps[f.id])
        void fullBlob(app.repo, f)
          .then(decode)
          .then((bm) => setBitmaps((b) => ({ ...b, [f.id]: bm })))
          .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.before?.fileId, p.after?.fileId]);

  const sides = useMemo(() => {
    const out: { before?: Side; after?: Side } = {};
    for (const k of ["before", "after"] as const) {
      const s = p[k];
      const f = s && ctx.files.find((x) => x.id === s.fileId);
      if (s && f && bitmaps[f.id]) out[k] = { bitmap: bitmaps[f.id], file: f, panX: s.panX, panY: s.panY, zoom: s.zoom };
    }
    return out;
  }, [p, bitmaps, ctx.files]);
  const ready = p.mode === "single" ? Boolean(sides.before) : Boolean(sides.before && sides.after);
  useEffect(() => {
    if (canvas.current && ready) drawPost(canvas.current, p, sides, logo.current, dragging);
  }, [p, sides, ready, dragging]);

  const set = (k: "before" | "after", v: Partial<Pick>) => setP((x) => ({ ...x, [k]: { ...(x[k] as Pick), ...v } }));
  const areaAt = (e: React.PointerEvent | React.WheelEvent) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * c.width;
    const y = ((e.clientY - r.top) / r.height) * c.height;
    return areas(p).find((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h);
  };

  const exportPost = async () => {
    if (!canvas.current || !ready || !consent) return;
    setBusy(true);
    try {
      drawPost(canvas.current, p, sides, logo.current, false);
      const blob = await new Promise<Blob>((res, rej) => canvas.current!.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), `image/${format}`, 0.92));
      const name = `${today()} - ${p.mode === "single" ? tr("صورة") : tr("قبل وبعد")}.${format === "png" ? "png" : "jpg"}`;
      // Download now.
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      // Keep it in the patient's «منشورات» folder, with the post's settings.
      const meta = { patientId: ctx.patient.id, visitId: p.before?.visitId ?? ctx.visit?.id ?? "", kind: "post" as const, name, mime: blob.type, size: blob.size };
      const url = await app.repo.startUpload(meta);
      const file = await app.repo.sendBytes(url, blob, 0, () => undefined, meta);
      if (p.imageId && p.imageId !== file.id) await app.repo.trashFile(p.imageId).catch(() => undefined);
      const saved = await app.repo.savePost({ ...p, imageId: file.id });
      setP(saved);
      if (!ctx.patient.consentAt) await app.repo.updatePatient({ ...(await app.repo.getPatient(ctx.patient.id)), consentAt: new Date().toISOString() }).catch(() => undefined);
      await ctx.reloadFiles();
      window.dispatchEvent(new Event(POSTS_CHANGED));
      toast(tr("تم تصدير المنشور وحفظه في ملف المريض."));
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    } finally {
      setBusy(false);
    }
  };

  const Seg = <T extends string>({ value, options, onChange }: { value: T; options: [T, string, React.ReactNode?][]; onChange: (v: T) => void }) => (
    <div className="im-seg w-full" role="tablist">
      {options.map(([v, label, icon]) => (
        <button key={v} role="tab" aria-selected={value === v} className="flex flex-1 items-center justify-center gap-1.5" onClick={() => onChange(v)}>
          {icon}
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="im-root fixed inset-0 z-50 flex flex-col" style={{ background: "var(--im-bg)" }} role="dialog" aria-modal="true" aria-label={tr("إنشاء منشور")}>
      <header className="flex h-14 flex-shrink-0 items-center gap-3 border-b px-3" style={{ background: "var(--im-surface)", borderColor: "var(--im-line)" }}>
        <button className="im-icon-btn" onClick={step === 2 ? () => setStep(1) : onClose} aria-label={step === 2 ? tr("السابق") : tr("إغلاق")}>
          <ArrowRight className="h-5 w-5 ltr:-scale-x-100" />
        </button>
        <p className="font-extrabold">
          {tr("إنشاء منشور")} <span className="im-muted text-sm font-normal">· {step === 1 ? tr("المحتوى") : tr("التصدير")}</span>
        </p>
        <span className="flex gap-1">
          {[1, 2].map((n) => (
            <span key={n} className="h-1.5 w-1.5 rounded-full" style={{ background: n === step ? "var(--im-brand)" : "var(--im-line)" }} />
          ))}
        </span>
        <span className="ms-auto">
          {step === 1 ? (
            <button className="im-btn im-btn-primary" disabled={!ready} onClick={() => setStep(2)}>
              {tr("التالي")}
            </button>
          ) : (
            <button className="im-btn im-btn-primary" disabled={!ready || !consent || busy} onClick={() => void exportPost()}>
              <Download className="h-4 w-4" />
              {busy ? tr("جارٍ التصدير…") : tr("تصدير")}
            </button>
          )}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="im-scroll w-full flex-shrink-0 space-y-4 overflow-y-auto border-b p-4 md:w-80 md:border-b-0 md:border-e" style={{ background: "var(--im-surface)", borderColor: "var(--im-line)" }}>
          {step === 1 ? (
            <>
              <section>
                <p className="im-muted mb-1.5 text-[11px] font-bold">{tr("نوع التصدير")}</p>
                <Seg value={p.mode} options={[["beforeAfter", tr("قبل وبعد")], ["single", tr("صورة واحدة")]]} onChange={(mode) => setP({ ...p, mode })} />
              </section>
              {p.mode === "beforeAfter" && (
                <section>
                  <p className="im-muted mb-1.5 text-[11px] font-bold">{tr("التخطيط")}</p>
                  <Seg value={p.layout} options={[["stacked", tr("فوق بعض"), <Rows2 key="r" className="h-4 w-4" />], ["sideBySide", tr("جنباً إلى جنب"), <Columns2 key="c" className="h-4 w-4" />]]} onChange={(layout) => setP({ ...p, layout })} />
                </section>
              )}
              {(p.mode === "single" ? (["before"] as const) : (["before", "after"] as const)).map((k) => (
                <section key={k} className="border-t pt-3" style={{ borderColor: "var(--im-line)" }}>
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-sm font-bold">
                      <span className="im-dot" style={{ background: k === "before" ? "#DAACAB" : "var(--im-accent)" }} />
                      {p.mode === "single" ? tr("الصورة") : k === "before" ? tr("صورة قبل") : tr("صورة بعد")}
                    </p>
                    <span className="im-muted text-xs">{tr("اختر واحدة")}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {ctx.visits.map((v) => (
                      <button key={v.id} className="im-chip" style={visitFor[k] === v.id ? { background: "var(--im-brand)", color: "var(--im-on-brand)" } : undefined} onClick={() => setVisitFor({ ...visitFor, [k]: v.id })}>
                        {visitLabel(v.label) || VISIT_TYPE_NAMES[v.type]}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {visitFor[k] && photos(visitFor[k]!).length === 0 && <p className="im-muted col-span-3 rounded-lg bg-[var(--im-surface-2)] px-3 py-4 text-center text-xs">{tr("لا توجد صور في هذه الزيارة")}</p>}
                    {visitFor[k] &&
                      photos(visitFor[k]!).map((f) => (
                        <Thumb key={f.id} f={f} app={app} on={p[k]?.fileId === f.id} onPick={() => setP({ ...p, [k]: { visitId: visitFor[k]!, fileId: f.id, panX: 0, panY: 0, zoom: 1 } })} />
                      ))}
                  </div>
                </section>
              ))}
              {ready && <p className="im-muted text-xs">{tr("اسحب داخل المعاينة لمحاذاة كل صورة، واستخدم عجلة الفأرة للتكبير.")}</p>}
            </>
          ) : (
            <>
              <section>
                <p className="im-muted mb-1.5 text-[11px] font-bold">{tr("المقاس")}</p>
                <div className="space-y-1">
                  {(Object.keys(SIZES) as Post["size"][]).map((s) => (
                    <label key={s} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--im-surface-2)]">
                      <input type="radio" checked={p.size === s} onChange={() => setP({ ...p, size: s })} />
                      {SIZES[s].name}
                    </label>
                  ))}
                </div>
              </section>
              {p.mode === "beforeAfter" && (
                <section className="grid grid-cols-2 gap-2">
                  <label className="im-label">
                    {tr("عنوان قبل")}
                    <input className="im-input mt-1" value={p.labels.before} maxLength={20} onChange={(e) => setP({ ...p, labels: { ...p.labels, before: e.target.value } })} />
                  </label>
                  <label className="im-label">
                    {tr("عنوان بعد")}
                    <input className="im-input mt-1" value={p.labels.after} maxLength={20} onChange={(e) => setP({ ...p, labels: { ...p.labels, after: e.target.value } })} />
                  </label>
                </section>
              )}
              <label className="im-label">
                {tr("سطر الطبيب (اختياري)")}
                <input className="im-input mt-1" value={p.doctorLine ?? ""} maxLength={50} onChange={(e) => setP({ ...p, doctorLine: e.target.value || undefined })} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={p.brandFrame} onChange={(e) => setP({ ...p, brandFrame: e.target.checked })} />
                {tr("إطار وشعار دنتيرا")}
              </label>
              <section>
                <p className="im-muted mb-1.5 text-[11px] font-bold">{tr("الصيغة")}</p>
                <Seg value={format} options={[["png", "PNG"], ["jpeg", "JPEG"]]} onChange={setFormat} />
              </section>
              <label className="flex items-start gap-2 rounded-xl p-3 text-sm font-semibold" style={{ background: consent ? "var(--im-good-soft)" : "var(--im-warn-soft)" }}>
                <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                {tr("تم الحصول على موافقة المريض الكتابية على النشر")}
              </label>
            </>
          )}
        </aside>
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          {ready ? (
            <canvas
              ref={canvas}
              className="max-h-full max-w-full touch-none rounded-xl shadow-lg"
              style={{ aspectRatio: `${SIZES[p.size].w} / ${SIZES[p.size].h}`, cursor: step === 1 ? "grab" : "default" }}
              onPointerDown={(e) => {
                if (step !== 1) return;
                const a = areaAt(e);
                const s = a && p[a.key];
                if (!a || !s) return;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                drag.current = { key: a.key, x: e.clientX, y: e.clientY, px: s.panX, py: s.panY };
                setDragging(true);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || !canvas.current) return;
                const r = canvas.current.getBoundingClientRect();
                const a = areas(p).find((x) => x.key === d.key)!;
                const k = canvas.current.width / r.width;
                set(d.key, { panX: d.px + ((e.clientX - d.x) * k) / a.w, panY: d.py + ((e.clientY - d.y) * k) / a.h });
              }}
              onPointerUp={() => {
                drag.current = null;
                setDragging(false);
              }}
              onWheel={(e) => {
                if (step !== 1) return;
                const a = areaAt(e);
                const s = a && p[a.key];
                if (a && s) set(a.key, { zoom: Math.min(4, Math.max(1, s.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))) });
              }}
            />
          ) : (
            <div className="im-muted flex aspect-square w-full max-w-xl flex-col items-center justify-center gap-2 rounded-xl text-sm" style={{ background: "var(--im-surface-2)" }}>
              <ImageIcon className="h-8 w-8" />
              {p.mode === "single" ? tr("اختر صورة للمعاينة") : tr("اختر صورة قبل وبعد للمعاينة")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Thumb({ f, app, on, onPick }: { f: StoredFile; app: AppContext; on: boolean; onPick: () => void }) {
  const url = useThumb(app.repo, f);
  return (
    <button className="aspect-square overflow-hidden rounded-lg bg-[var(--im-surface-2)]" style={on ? { outline: "3px solid var(--im-brand)", outlineOffset: 1 } : undefined} onClick={onPick} aria-pressed={on}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={f.fileName} className="h-full w-full object-cover" />}
    </button>
  );
}
