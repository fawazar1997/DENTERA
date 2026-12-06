"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Camera, Download, Eye, EyeOff, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { RepoError } from "@/lib/imaging/client/repo";
import { toBinaryStl } from "@/lib/imaging/mesh/core";
import { encodeMesh, studyModels } from "@/lib/imaging/mesh/client";
import type { Jaw, StoredFile } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { errorText, useConfirm, useToast } from "../ui";
import { pickFiles } from "../photos/upload";
import { onScanJobs, stepName, uploadScans, type ScanJob } from "./scanUpload";
import { decodeScan, Viewer3D, type ViewerHandle, type ViewPreset } from "./Viewer3D";
import { tr } from "@/lib/imaging/lang";

export const JAW_NAMES: Record<Jaw, string> = { upper: tr("علوي"), lower: tr("سفلي"), bite: tr("إطباق"), other: tr("أخرى") };
const mb = (n: number) => (n >= 1024 * 1024 ? tr("{0} ميجابايت", (n / 1024 / 1024).toFixed(1)) : tr("{0} كيلوبايت", Math.max(1, Math.round(n / 1024))));
const PRESETS: { id: ViewPreset; name: string }[] = [
  { id: "front", name: tr("أمامي") },
  { id: "top", name: tr("علوي") },
  { id: "bottom", name: tr("سفلي") },
  { id: "right", name: tr("يمين") },
  { id: "left", name: tr("يسار") },
];

/** Study models option (built in the next step): kept per browser. */
export function useAutoModels(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(true);
  useEffect(() => {
    try {
      setV(localStorage.getItem("im-auto-models") !== "0");
    } catch {
      // Default on.
    }
  }, []);
  return [
    v,
    (x: boolean) => {
      setV(x);
      try {
        localStorage.setItem("im-auto-models", x ? "1" : "0");
      } catch {
        // Not kept.
      }
    },
  ];
}

/** «المسح ثلاثي الأبعاد»: the visit's scans (and study models) in one 3D view. */
export function ScansTab({ ctx, app, extra }: { ctx: PatientContext; app: AppContext; extra?: React.ReactNode }) {
  const toast = useToast();
  const confirm = useConfirm();
  const viewer = useRef<ViewerHandle>(null);
  const [jobs, setJobs] = useState<ScanJob[]>([]);
  const [bytes, setBytes] = useState<Record<string, ArrayBuffer>>({});
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [stone, setStone] = useState(false);
  const [info, setInfo] = useState<Record<string, { triangles: number; size: [number, number, number] }>>({});
  const [over, setOver] = useState(false);
  const [autoModels, setAutoModels] = useAutoModels();
  const [models, setModels] = useState<{ visitId: string; step?: string; warn?: string; error?: string } | null>(null);
  const [show, setShow] = useState<"scans" | "models">("scans");
  const [apart, setApart] = useState(false);
  const tried = useRef(new Set<string>());
  useEffect(() => onScanJobs(setJobs), []);
  const allScans = useMemo(() => ctx.files.filter((f) => f.visitId === ctx.visit?.id && (f.kind === "scan" || f.kind === "studyModel") && !f.original), [ctx.files, ctx.visit?.id]);
  const hasModels = allScans.some((f) => f.kind === "studyModel");
  useEffect(() => setShow(hasModels ? "models" : "scans"), [hasModels]);
  const scans = useMemo(() => allScans.filter((f) => (show === "models" && hasModels ? f.kind === "studyModel" : f.kind === "scan")), [allScans, show, hasModels]);
  const originals = ctx.files.filter((f) => f.visitId === ctx.visit?.id && f.original);
  const pending = app.pending.filter((p) => p.meta.visitId === ctx.visit?.id && (p.meta.kind === "scan" || p.meta.kind === "studyModel"));
  const myJobs = jobs.filter((j) => j.visitId === ctx.visit?.id);

  useEffect(() => {
    let alive = true;
    for (const f of allScans)
      if (!bytes[f.id])
        void app.repo
          .fileBlob(f)
          .then((b) => b.arrayBuffer())
          .then((buf) => alive && setBytes((x) => ({ ...x, [f.id]: buf })))
          .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allScans, app.repo]);

  const items = useMemo(
    () => scans.filter((f) => bytes[f.id]).map((f) => ({ id: f.id, bytes: bytes[f.id], visible: !hidden[f.id], offset: f.kind === "studyModel" && f.jaw === "upper" && apart ? 18 : 0, flat: f.kind === "studyModel" })),
    [scans, bytes, hidden, apart]
  );

  // Study models: as soon as the visit has an upper and a lower scan (and none yet).
  const upperScan = allScans.find((f) => f.kind === "scan" && f.jaw === "upper");
  const lowerScan = allScans.find((f) => f.kind === "scan" && f.jaw === "lower");
  const modelsPending = app.pending.some((p) => p.meta.visitId === ctx.visit?.id && p.meta.kind === "studyModel");
  const canModel = Boolean(upperScan && lowerScan && !hasModels && !modelsPending && (!models || models.visitId !== ctx.visit?.id || models.error || models.warn));
  const makeModels = async () => {
    if (!upperScan || !lowerScan || !ctx.visit) return;
    const visitId = ctx.visit.id;
    tried.current.add(visitId);
    setModels({ visitId, step: tr("تحميل المسح") });
    try {
      const toMesh = async (f: StoredFile) => {
        const g = await decodeScan(f.id, bytes[f.id] ?? (await (await app.repo.fileBlob(f)).arrayBuffer()));
        const pos = Float32Array.from(g.getAttribute("position").array as Float32Array);
        const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
        return { positions: pos, indices: idx };
      };
      const [u, l] = await Promise.all([toMesh(upperScan), toMesh(lowerScan)]);
      setModels({ visitId, step: tr("بناء القواعد") });
      const r = await studyModels(u, l);
      if (!r.bite) return setModels({ visitId, warn: tr("المسحان غير مسجلين في وضع الإطباق — صدّرهما من الماسح مع تسجيل العضّة") });
      setModels({ visitId, step: tr("الضغط والحفظ") });
      const [du, dl] = await Promise.all([encodeMesh(r.upper), encodeMesh(r.lower)]);
      const item = (jaw: "upper" | "lower", drc: Uint8Array, rep: typeof r.report.upper) => ({
        meta: { patientId: ctx.patient.id, visitId, kind: "studyModel" as const, jaw, name: `${jaw}-model.drc`, mime: "application/octet-stream", size: drc.byteLength, triangles: rep.triangles, watertight: rep.watertight },
        blob: new Blob([drc.slice().buffer as ArrayBuffer], { type: "application/octet-stream" }),
      });
      await app.queue.add([item("upper", du, r.report.upper), item("lower", dl, r.report.lower)]);
      setModels(null);
      toast(tr("أُنشئت النماذج الدراسية وجارٍ حفظها."));
    } catch {
      setModels({ visitId, error: tr("تعذّر إنشاء النماذج الدراسية.") });
    }
  };
  useEffect(() => {
    if (autoModels && canModel && ctx.visit && !tried.current.has(ctx.visit.id) && upperScan && lowerScan && bytes[upperScan.id] && bytes[lowerScan.id]) void makeModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoModels, canModel, bytes, upperScan?.id, lowerScan?.id]);
  const drop = async (files: File[]) => {
    const ok = files.filter((f) => /\.(stl|ply|obj)$/i.test(f.name));
    if (ok.length < files.length) toast(tr("تُقبل ملفات STL و PLY و OBJ فقط."), "error");
    if (ok.length) await uploadScans(ok, ctx, app);
  };
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await ctx.reloadFiles();
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };
  const downloadStl = async (f: StoredFile) => {
    const g = await decodeScan(f.id, bytes[f.id]);
    const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.getAttribute("position").count }, (_, i) => i);
    const stl = toBinaryStl({ positions: g.getAttribute("position").array as Float32Array, indices: idx });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([stl.slice().buffer as ArrayBuffer], { type: "model/stl" }));
    a.download = f.fileName.replace(/\.drc$/i, "") + ".stl";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const exportPng = () => {
    const url = viewer.current?.png();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = tr("مسح-{0}-{1}.png", ctx.patient.fileNo, ctx.visit?.date);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const empty = allScans.length === 0 && !pending.length && !myJobs.length;
  return (
    <div
      className={`space-y-3 rounded-2xl ${over ? "im-dropzone" : ""}`}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes("Files")) {
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        void drop([...e.dataTransfer.files]);
      }}
    >
      {empty ? (
        <div className="im-dashed flex flex-col items-center gap-3 px-6 py-12 text-center">
          <Box className="im-muted h-10 w-10" />
          <p className="font-bold">{tr("لا يوجد مسح ثلاثي الأبعاد بعد")}</p>
          <p className="im-ink2 max-w-md text-sm leading-7">{tr("اسحب ملفات STL أو PLY أو OBJ هنا أو اخترها من جهازك. يُضغط كل مسح داخل المتصفح قبل حفظه.")}</p>
          <button className="im-btn im-btn-primary" onClick={() => void pickFiles(".stl,.ply,.obj", true).then(drop)}>
            <Upload className="h-4 w-4" />
            {tr("رفع مسح")}
          </button>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={autoModels} onChange={(e) => setAutoModels(e.target.checked)} />
            {tr("إنشاء نماذج دراسية تلقائياً")}
          </label>
          <p className="im-muted -mt-2 max-w-sm text-xs">{tr("على قواعد تقويمية، فور رفع مسح علوي وسفلي.")}</p>
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="im-card overflow-hidden">
            <div className="im-scroll flex flex-wrap items-center gap-1 overflow-x-auto border-b p-2" style={{ borderColor: "var(--im-line)" }}>
              {PRESETS.map((p) => (
                <button key={p.id} className="im-btn im-btn-sm" onClick={() => viewer.current?.view(p.id)}>
                  {p.name}
                </button>
              ))}
              <button className="im-icon-btn" onClick={() => viewer.current?.reset()} aria-label={tr("إعادة الضبط")} title={tr("إعادة الضبط")}>
                <RotateCcw className="h-4 w-4" />
              </button>
              <span className="ms-auto flex flex-wrap gap-1">
                {hasModels && (
                  <span className="im-seg" role="tablist">
                    <button role="tab" aria-selected={show === "scans"} onClick={() => setShow("scans")}>
                      {tr("المسح")}
                    </button>
                    <button role="tab" aria-selected={show === "models"} onClick={() => setShow("models")}>
                      {tr("النماذج")}
                    </button>
                  </span>
                )}
                {show === "models" && hasModels && (
                  <span className="im-seg" role="tablist">
                    <button role="tab" aria-selected={!apart} onClick={() => setApart(false)}>
                      {tr("مطبقة")}
                    </button>
                    <button role="tab" aria-selected={apart} onClick={() => setApart(true)}>
                      {tr("مفتوحة")}
                    </button>
                  </span>
                )}
                <button className={`im-btn im-btn-sm ${!stone ? "im-btn-primary" : ""}`} onClick={() => setStone(false)}>
                  {tr("ألوان الماسح")}
                </button>
                <button className={`im-btn im-btn-sm ${stone ? "im-btn-primary" : ""}`} onClick={() => setStone(true)}>
                  {tr("جبس")}
                </button>
                <button className="im-icon-btn" onClick={exportPng} aria-label={tr("تصدير صورة")} title={tr("تصدير صورة")}>
                  <Camera className="h-4 w-4" />
                </button>
              </span>
            </div>
            <div className="relative h-[min(52vh,420px)] touch-none bg-[var(--im-surface-2)] sm:h-[min(65vh,560px)]">
              <Viewer3D ref={viewer} items={items} stone={stone} onInfo={(id, i) => setInfo((x) => ({ ...x, [id]: i }))} />
              {scans.length > 0 && !items.length && (
                <p className="im-muted absolute inset-0 flex items-center justify-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tr("جارٍ تحميل المسح…")}
                </p>
              )}
            </div>
          </section>
          <aside className="space-y-2">
            <div className="im-card flex flex-wrap items-center gap-2 p-3">
              <button className="im-btn im-btn-sm" onClick={() => void pickFiles(".stl,.ply,.obj", true).then(drop)}>
                <Upload className="h-4 w-4" />
                {tr("رفع مسح")}
              </button>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={autoModels} onChange={(e) => setAutoModels(e.target.checked)} />
                {tr("نماذج دراسية تلقائياً")}
              </label>
            </div>
            {models && models.visitId === ctx.visit?.id && (
              <div className="im-card p-3 text-sm">
                <p className="font-semibold">{tr("النماذج الدراسية")}</p>
                <p className="flex items-center gap-1 text-xs" style={{ color: models.warn ? "var(--im-warn)" : models.error ? "var(--im-bad)" : "var(--im-muted)" }}>
                  {models.step && <Loader2 className="h-3 w-3 animate-spin" />}
                  {models.warn ?? models.error ?? tr("جارٍ {0}…", models.step)}
                </p>
              </div>
            )}
            {canModel && (!models || models.visitId !== ctx.visit?.id || models.warn || models.error) && (
              <button className="im-btn im-btn-sm w-full" onClick={() => void makeModels()}>
                <Box className="h-4 w-4" />
                {tr("إنشاء النماذج الدراسية")}
              </button>
            )}
            {!upperScan !== !lowerScan && <p className="im-muted px-1 text-xs">{tr("للنماذج الدراسية: مسح علوي وسفلي، وحدّد الفك لكل مسح.")}</p>}
            {myJobs.map((j) => (
              <div key={j.id} className="im-card p-3 text-sm">
                <p className="truncate font-semibold" dir="ltr">
                  {j.name}
                </p>
                <p className="im-muted flex items-center gap-1 text-xs" style={j.error ? { color: "var(--im-bad)" } : undefined}>
                  {!j.error && <Loader2 className="h-3 w-3 animate-spin" />}
                  {j.error ?? tr("جارٍ {0}…", stepName(j.step))}
                </p>
              </div>
            ))}
            {pending.map((p) => (
              <div key={p.id} className="im-card p-3 text-sm">
                <p className="truncate font-semibold" dir="ltr">
                  {p.meta.name}
                </p>
                <p className="im-muted text-xs">{p.state === "failed" ? tr("تعذّر الرفع") : tr("جارٍ الرفع {0}%", Math.round(p.progress * 100))}</p>
              </div>
            ))}
            {scans.map((f) => (
              <div key={f.id} className="im-card space-y-2 p-3 text-sm">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold" dir="ltr" title={f.fileName}>
                      {f.fileName}
                    </p>
                    <p className="im-muted text-xs">{f.kind === "studyModel" ? tr("نموذج دراسي {0}", f.jaw === "upper" ? tr("علوي") : tr("سفلي")) : tr("مسح")}</p>
                  </div>
                  <button className="im-icon-btn !h-8 !w-8" onClick={() => setHidden((h) => ({ ...h, [f.id]: !h[f.id] }))} aria-label={hidden[f.id] ? tr("إظهار") : tr("إخفاء")}>
                    {hidden[f.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  {tr("الفك")}
                  <select className="im-input !min-h-[36px] py-1 text-xs" value={f.jaw ?? "other"} onChange={(e) => void run(() => app.repo.updateFile(f.id, { jaw: e.target.value as Jaw }))}>
                    {(Object.keys(JAW_NAMES) as Jaw[]).map((j) => (
                      <option key={j} value={j}>
                        {JAW_NAMES[j]}
                      </option>
                    ))}
                  </select>
                </label>
                {f.kind === "studyModel" && <p className="text-xs" style={{ color: f.watertight ? "var(--im-good)" : "var(--im-warn)" }}>{f.watertight ? tr("مغلق وصالح للطباعة ✓") : tr("تحقق من الإغلاق")}</p>}
                {f.compressed && (
                  <p className="text-xs" style={{ color: "var(--im-good)" }}>
                    {tr("تم الضغط: {0} ← {1}", mb(f.compressed.originalBytes), mb(f.compressed.storedBytes))}
                  </p>
                )}
                {info[f.id] && (
                  <p className="im-muted text-xs">
                    {info[f.id].triangles.toLocaleString("en-US")} {tr("مثلث")} · <span dir="ltr">{info[f.id].size.map((n) => n.toFixed(1)).join(" × ")} mm</span>
                  </p>
                )}
                <div className="flex gap-1">
                  <button className="im-btn im-btn-sm" disabled={!bytes[f.id]} onClick={() => void downloadStl(f)}>
                    <Download className="h-4 w-4" />
                    {f.kind === "studyModel" ? tr("تنزيل للطباعة") : tr("تنزيل STL")}
                  </button>
                  <button
                    className="im-icon-btn !h-8 !w-8"
                    aria-label={tr("حذف")}
                    onClick={async () => {
                      if (await confirm({ title: tr("حذف المسح"), text: tr("يُنقل «{0}» إلى سلة Google Drive.", f.fileName), ok: tr("حذف"), danger: true })) await run(() => app.repo.trashFile(f.id));
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            {originals.length > 0 && <p className="im-muted px-1 text-xs">{originals.length} {tr("ملف أصلي محفوظ بجانب المضغوط (في تبويب الملفات).")}</p>}
            {extra}
          </aside>
        </div>
      )}
    </div>
  );
}
