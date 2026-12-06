"use client";
// Small building blocks of Dentera Imaging: modals (never alert/confirm/prompt), chips, fields.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { STATUS_NAMES, type TreatmentStatus } from "@/lib/imaging/types";
import { tr } from "@/lib/imaging/lang";

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const first = box.current?.querySelector<HTMLElement>("input,select,textarea,button[data-autofocus]");
    first?.focus();
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className={`im-card flex max-h-[92vh] w-full flex-col shadow-2xl ${wide ? "sm:max-w-4xl" : "sm:max-w-lg"}`}>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3" style={{ borderColor: "var(--im-line)" }}>
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="im-icon-btn" onClick={onClose} aria-label={tr("إغلاق")}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="im-scroll overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-3" style={{ borderColor: "var(--im-line)" }}>{footer}</div>}
      </div>
    </div>
  );
}

type ConfirmOptions = { title: string; text?: ReactNode; ok?: string; danger?: boolean; typeToConfirm?: string };
const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);
const ToastContext = createContext<(text: string, kind?: "ok" | "error") => void>(() => undefined);

/** In-app confirmations and short notices for the whole app. */
export function DialogsProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState("");
  const [toasts, setToasts] = useState<{ id: number; text: string; kind: "ok" | "error" }[]>([]);
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => { setTyped(""); setAsk({ ...o, resolve }); }), []);
  const toast = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const close = (v: boolean) => {
    ask?.resolve(v);
    setAsk(null);
  };
  const blocked = Boolean(ask?.typeToConfirm) && typed.trim() !== ask?.typeToConfirm;
  return (
    <ConfirmContext.Provider value={confirm}>
      <ToastContext.Provider value={toast}>
        {children}
        {ask && (
          <Modal
            title={ask.title}
            onClose={() => close(false)}
            footer={
              <>
                <button className="im-btn" onClick={() => close(false)}>
                  {tr("إلغاء")}
                </button>
                <button data-autofocus className={`im-btn ${ask.danger ? "im-btn-primary" : "im-btn-primary"}`} disabled={blocked} onClick={() => close(true)}>
                  {ask.ok ?? tr("تأكيد")}
                </button>
              </>
            }
          >
            {ask.text && <div className="im-ink2 text-sm leading-7">{ask.text}</div>}
            {ask.typeToConfirm && (
              <label className="im-label mt-3">
                {tr("اكتب «{0}» للتأكيد", ask.typeToConfirm)}
                <input className="im-input mt-1" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} />
              </label>
            )}
          </Modal>
        )}
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
          {toasts.map((t) => (
            <p key={t.id} className="im-card pointer-events-auto max-w-md px-4 py-2.5 text-sm font-semibold shadow-lg" style={{ color: t.kind === "error" ? "var(--im-bad)" : "var(--im-ink)" }}>
              {t.text}
            </p>
          ))}
        </div>
      </ToastContext.Provider>
    </ConfirmContext.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmContext);
export const useToast = () => useContext(ToastContext);

/** Closes a menu on a tap / click outside `ref` or on Esc (touch screens have no mouse-leave). */
export function useDismiss(open: boolean, close: () => void, ref: { current: HTMLElement | null }) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref]);
}

export function StatusChip({ status }: { status: TreatmentStatus }) {
  return <span className={`im-chip im-chip-${status}`}>{STATUS_NAMES[status]}</span>;
}

/** Messages for the repository's error codes. */
export function errorText(code: string): string {
  return (
    {
      "file-no-taken": tr("رقم الملف مستخدم لمريض آخر."),
      fields: tr("أكمل الحقول المطلوبة."),
      conflict: tr("عدّل مستخدم آخر هذا الملف. أعد التحميل لرؤية آخر نسخة."),
      offline: tr("لا يوجد اتصال بالإنترنت."),
      "signed-out": tr("انتهت جلسة الدخول. سجّل الدخول من جديد."),
      "no-folder": tr("لم يُربط مجلد Google Drive بعد (لوحة التحكم ← ملف التصوير)."),
      drive: tr("تعذّر الوصول إلى Google Drive. حاول بعد قليل."),
      "not-found": tr("لم يُعثر عليه (ربما حُذف)."),
      confirm: tr("رقم الملف غير مطابق."),
      doctor: tr("اختر الطبيب من القائمة."),
    } as Record<string, string>
  )[code] ?? tr("حدث خطأ. حاول مرة أخرى.");
}
