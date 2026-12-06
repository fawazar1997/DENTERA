"use client";

import { useState } from "react";
import { today, VISIT_TYPE_NAMES, type Visit, type VisitType } from "@/lib/imaging/types";
import { Modal } from "./ui";
import { tr } from "@/lib/imaging/lang";

const DEFAULT_LABELS: Record<VisitType, string> = { consultation: tr("استشارة"), records: tr("قبل العلاج"), followup: tr("متابعة"), debond: tr("بعد العلاج"), retention: tr("تثبيت") };

/** New visit / edit visit (date defaults to today; a label is required). */
export function VisitForm({ patientId, visit, count, onClose, onSave }: { patientId: string; visit?: Visit; count: number; onClose: () => void; onSave: (v: Visit) => Promise<string | null> }) {
  const [v, setV] = useState<Visit>(visit ?? { id: crypto.randomUUID(), patientId, date: today(), type: count ? "followup" : "records", label: count ? tr("متابعة {0}", count) : tr("قبل العلاج"), createdAt: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!v.label.trim()) return setError(tr("اكتب اسم الزيارة."));
    setBusy(true);
    setError(await onSave({ ...v, label: v.label.trim().slice(0, 40) }));
    setBusy(false);
  };
  return (
    <Modal
      title={visit ? tr("تعديل الزيارة") : tr("زيارة جديدة")}
      onClose={onClose}
      footer={
        <>
          <button className="im-btn" onClick={onClose}>
            {tr("إلغاء")}
          </button>
          <button className="im-btn im-btn-primary" disabled={busy} onClick={submit}>
            {busy ? tr("جارٍ الحفظ…") : tr("حفظ")}
          </button>
        </>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="im-label">
          {tr("التاريخ")}
          <input type="date" className="im-input mt-1" required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </label>
        <label className="im-label">
          {tr("نوع الزيارة")}
          <select
            className="im-input mt-1"
            value={v.type}
            onChange={(e) => {
              const type = e.target.value as VisitType;
              setV({ ...v, type, label: Object.values(DEFAULT_LABELS).includes(v.label) || /^(متابعة|Progress) \d+$/.test(v.label) ? (type === "followup" ? tr("متابعة {0}", Math.max(1, count)) : DEFAULT_LABELS[type]) : v.label });
            }}
          >
            {(Object.keys(VISIT_TYPE_NAMES) as VisitType[]).map((t) => (
              <option key={t} value={t}>
                {VISIT_TYPE_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="im-label sm:col-span-2">
          {tr("اسم الزيارة")} * <span className="im-muted font-normal">{tr("(مثل «قبل العلاج»، «متابعة 3»، «بعد العلاج»)")}</span>
          <input className="im-input mt-1" required maxLength={40} value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} />
        </label>
        <label className="im-label sm:col-span-2">
          {tr("ملاحظات")}
          <textarea className="im-input mt-1 min-h-[70px]" value={v.notes ?? ""} onChange={(e) => setV({ ...v, notes: e.target.value || undefined })} />
        </label>
        <button type="submit" className="hidden" />
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--im-bad)" }}>
          {error}
        </p>
      )}
    </Modal>
  );
}
