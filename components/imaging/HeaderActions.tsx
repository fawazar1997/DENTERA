"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, FileText, Sparkles, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import type { Post } from "@/lib/imaging/types";
const PostComposer = dynamic(() => import("./posts/PostComposer").then((m) => m.PostComposer), { ssr: false });
const ReportModal = dynamic(() => import("./report/ReportModal").then((m) => m.ReportModal), { ssr: false });
import { OPEN_POST } from "./posts/events";
import type { AppContext } from "./ImagingApp";
import type { PatientContext } from "./PatientPage";
import { pickFiles, uploadBatch } from "./photos/upload";
import { useDismiss, useToast } from "./ui";
import { tr } from "@/lib/imaging/lang";

/** The patient page's top actions: «رفع صور» (photos / X-rays / scans) and, later, posts and reports. */
export function HeaderActions({ ctx, app, extra }: { ctx: PatientContext; app: AppContext; extra?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  const closeMenu = useCallback(() => setOpen(false), []);
  useDismiss(open, closeMenu, menuRef);
  const [composer, setComposer] = useState<{ post?: Post } | null>(null);
  const [report, setReport] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const openPost = (e: Event) => setComposer({ post: (e as CustomEvent<Post>).detail });
    window.addEventListener(OPEN_POST, openPost);
    return () => window.removeEventListener(OPEN_POST, openPost);
  }, []);
  const go = async (accept: string, only?: "photo" | "xray") => {
    setOpen(false);
    if (!ctx.visit) return toast(tr("أضف زيارة أولاً."), "error");
    const files = await pickFiles(accept, true);
    if (!files.length) return;
    const sorted = await uploadBatch(files, ctx, app, only);
    toast(tr("أُضيف {0} ملف إلى قائمة الرفع.", sorted.length));
  };
  return (
    <>
      <span className="relative inline-flex" ref={menuRef}>
        <button className="im-btn im-btn-primary !rounded-e-none" onClick={() => void go("image/*", "photo")}>
          <Upload className="h-4 w-4" />
          {tr("رفع صور")}
        </button>
        <button className="im-btn im-btn-primary !rounded-s-none !border-s-white/30 !px-2.5" onClick={() => setOpen((x) => !x)} aria-haspopup="menu" aria-expanded={open} aria-label={tr("خيارات الرفع")}>
          <ChevronDown className="h-4 w-4" />
        </button>
        {open && (
          <span role="menu" className="im-card absolute end-0 top-11 z-30 flex w-44 flex-col p-1 shadow-xl">
            <button role="menuitem" className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]" onClick={() => void go("image/*", "photo")}>
              {tr("صور")}
            </button>
            <button role="menuitem" className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]" onClick={() => void go("image/*", "xray")}>
              {tr("أشعة")}
            </button>
            <button role="menuitem" className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]" onClick={() => void go(".stl,.ply,.obj")}>
              {tr("مسح ثلاثي الأبعاد")}
            </button>
          </span>
        )}
      </span>
      <button className="im-btn" style={{ borderRadius: 999 }} onClick={() => setComposer({})} aria-label={tr("إنشاء منشور")} title={tr("إنشاء منشور")}>
        <Sparkles className="h-4 w-4" />
        <span className="hidden sm:inline">{tr("إنشاء منشور")}</span>
      </button>
      <button className="im-btn" style={{ borderRadius: 999 }} onClick={() => setReport(true)} aria-label={tr("تقرير PDF")} title={tr("تقرير PDF")}>
        <FileText className="h-4 w-4" />
        <span className="hidden sm:inline">{tr("تقرير PDF")}</span>
      </button>
      {extra}
      {report && <ReportModal ctx={ctx} app={app} onClose={() => setReport(false)} />}
      {composer && <PostComposer ctx={ctx} app={app} post={composer.post} onClose={() => setComposer(null)} />}
    </>
  );
}
