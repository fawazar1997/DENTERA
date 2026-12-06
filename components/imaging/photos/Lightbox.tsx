"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Minus, Plus, RotateCcw, X } from "lucide-react";
import { transformOf } from "@/lib/imaging/client/images";
import type { Repo } from "@/lib/imaging/client/repo";
import { SLOT_NAMES, type StoredFile } from "@/lib/imaging/types";
import { fullBlob, useObjectUrl } from "./thumbs";
import { isEn, tr } from "@/lib/imaging/lang";

/** Full-size view: zoom (wheel / buttons), pan (drag), arrows between the visit's images, Esc closes. */
export function Lightbox({ repo, files, start, onClose }: { repo: Repo; files: StoredFile[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [progress, setProgress] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const f = files[i];
  const url = useObjectUrl(blob);
  const go = useCallback((d: number) => setI((x) => (x + d + files.length) % files.length), [files.length]);
  useEffect(() => {
    let alive = true;
    setBlob(null);
    setProgress(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    void fullBlob(repo, f, (p) => alive && setProgress(p)).then((b) => alive && setBlob(b)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [repo, f]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // Arabic (RTL): the left arrow is "next"; English: the right one.
      if (e.key === "ArrowLeft") go(isEn() ? -1 : 1);
      if (e.key === "ArrowRight") go(isEn() ? 1 : -1);
      if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(8, z * 1.25));
      if (e.key === "-") setZoom((z) => Math.max(1, z / 1.25));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, onClose]);
  if (!f) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white" role="dialog" aria-modal="true" aria-label={tr("عرض الصورة")}>
      <div className="flex items-center gap-2 p-2">
        <p className="min-w-0 flex-1 truncate px-2 text-sm">
          {f.slot ? SLOT_NAMES[f.slot] : tr("غير مصنف")} · <span dir="ltr">{f.fileName}</span> · {i + 1}/{files.length}
        </p>
        <button className="im-icon-btn !text-white hover:!bg-white/10" onClick={() => setZoom((z) => Math.max(1, z / 1.25))} aria-label={tr("تصغير")}>
          <Minus className="h-5 w-5" />
        </button>
        <button className="im-icon-btn !text-white hover:!bg-white/10" onClick={() => setZoom((z) => Math.min(8, z * 1.25))} aria-label={tr("تكبير")}>
          <Plus className="h-5 w-5" />
        </button>
        <button className="im-icon-btn !text-white hover:!bg-white/10" onClick={() => (setZoom(1), setPan({ x: 0, y: 0 }))} aria-label={tr("إعادة الضبط")}>
          <RotateCcw className="h-5 w-5" />
        </button>
        {url && (
          <a className="im-icon-btn !text-white hover:!bg-white/10" href={url} download={f.fileName} aria-label={tr("تنزيل")}>
            <Download className="h-5 w-5" />
          </a>
        )}
        <button className="im-icon-btn !text-white hover:!bg-white/10" onClick={onClose} aria-label={tr("إغلاق")}>
          <X className="h-6 w-6" />
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden"
        onWheel={(e) => setZoom((z) => Math.min(8, Math.max(1, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))))}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        }}
        onPointerMove={(e) => drag.current && setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y })}
        onPointerUp={() => (drag.current = null)}
        style={{ cursor: zoom > 1 ? "grab" : "default" }}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={f.slot ? SLOT_NAMES[f.slot] : f.fileName}
            draggable={false}
            className="max-h-full max-w-full select-none object-contain"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) ${transformOf(f)}` }}
          />
        ) : (
          <p className="text-sm opacity-80">{tr("جارٍ التحميل…")} {Math.round(progress * 100)}%</p>
        )}
        {files.length > 1 && (
          <>
            <button className="absolute start-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(-1)} aria-label={tr("السابقة")}>
              <ChevronRight className="h-6 w-6 ltr:-scale-x-100" />
            </button>
            <button className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(1)} aria-label={tr("التالية")}>
              <ChevronLeft className="h-6 w-6 ltr:-scale-x-100" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
