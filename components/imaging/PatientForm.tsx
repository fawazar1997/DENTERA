"use client";

import { doctorLabel, patientDoctor } from "@/lib/imaging/client/doctors";
import { useState } from "react";
import { BRANCH_NAMES, doctorKey, STATUS_NAMES, today, type Branch, type Patient, type TreatmentStatus } from "@/lib/imaging/types";
import type { DoctorRef } from "@/lib/imaging/client/repo";
import { Modal } from "./ui";
import { tr } from "@/lib/imaging/lang";

/** New patient / edit patient. */
export function PatientForm({
  patient,
  doctors,
  caseTypes = [],
  onClose,
  onSave,
}: {
  patient?: Patient;
  doctors: DoctorRef[];
  caseTypes?: string[];
  onClose: () => void;
  onSave: (p: Patient) => Promise<string | null>;
}) {
  // The doctor: from the people in the control panel; a patient saved before that is matched by name.
  const matchDoctor = (x: Patient): Patient => {
    if (x.doctorId && doctors.some((d) => d.id === x.doctorId)) return x;
    const d = doctors.find((d) => doctorKey(d.name) === doctorKey(x.doctor)) ?? (doctors.length === 1 ? doctors[0] : undefined);
    return d ? { ...x, doctorId: d.id, doctor: d.name } : x;
  };
  const [p, setP] = useState<Patient>(() =>
    matchDoctor(patient ?? {
      id: crypto.randomUUID(),
      fileNo: "",
      name: "",
      doctor: "",
      branch: "abha",
      status: "registration",
      statusSince: today(),
      createdAt: "",
      updatedAt: "",
    })
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Patient>(k: K, v: Patient[K]) => setP((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    if (!p.fileNo.trim() || !p.name.trim() || !p.doctor.trim()) return setError(tr("أكمل رقم الملف والاسم والطبيب."));
    setBusy(true);
    setError(await onSave({ ...p, fileNo: p.fileNo.trim(), name: p.name.trim(), doctor: p.doctor.trim() }));
    setBusy(false);
  };
  return (
    <Modal
      title={patient ? tr("تعديل بيانات المريض") : tr("مريض جديد")}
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
          {tr("رقم الملف *")}
          <input className="im-input mt-1" dir="ltr" required value={p.fileNo} onChange={(e) => set("fileNo", e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))))} />
        </label>
        <label className="im-label">
          {tr("الاسم *")}
          <input className="im-input mt-1" required value={p.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="im-label">
          {tr("الجنس")}
          <select className="im-input mt-1" value={p.gender ?? ""} onChange={(e) => set("gender", (e.target.value || undefined) as Patient["gender"])}>
            <option value="">—</option>
            <option value="m">{tr("ذكر")}</option>
            <option value="f">{tr("أنثى")}</option>
          </select>
        </label>
        <label className="im-label">
          {tr("تاريخ الميلاد")}
          <input type="date" className="im-input mt-1" value={p.birthDate ?? ""} onChange={(e) => set("birthDate", e.target.value || undefined)} />
        </label>
        <label className="im-label">
          {tr("الطبيب *")}
          <select
            className="im-input mt-1"
            required
            value={p.doctorId ?? (p.doctor ? "keep" : "")}
            disabled={doctors.length === 1 && Boolean(p.doctorId)}
            onChange={(e) => {
              const d = doctors.find((d) => d.id === e.target.value);
              if (d) setP((x) => ({ ...x, doctorId: d.id, doctor: d.name }));
            }}
          >
            {!p.doctorId && (
              <option value={p.doctor ? "keep" : ""} disabled={!p.doctor}>
                {p.doctor ? patientDoctor(p) : tr("اختر الطبيب")}
              </option>
            )}
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {doctorLabel(d)}
              </option>
            ))}
          </select>
          {doctors.length === 0 && <span className="im-muted mt-1 block text-xs">{tr("لا يوجد أطباء بعد. يضيفهم المدير من لوحة التحكم ← ملف التصوير.")}</span>}
        </label>
        <label className="im-label">
          {tr("الفرع")}
          <select className="im-input mt-1" value={p.branch} onChange={(e) => set("branch", e.target.value as Branch)}>
            {(Object.keys(BRANCH_NAMES) as Branch[]).map((b) => (
              <option key={b} value={b}>
                {BRANCH_NAMES[b]}
              </option>
            ))}
          </select>
        </label>
        <label className="im-label">
          {tr("الحالة")}
          <select className="im-input mt-1" value={p.status} onChange={(e) => set("status", e.target.value as TreatmentStatus)}>
            {(Object.keys(STATUS_NAMES) as TreatmentStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_NAMES[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="im-label sm:col-span-2">
          {tr("نوع الحالة")}
          <select className="im-input mt-1" value={p.caseType ?? ""} onChange={(e) => set("caseType", e.target.value || undefined)}>
            <option value="">—</option>
            {[...new Set([...caseTypes, ...(p.caseType ? [p.caseType] : [])])].map((t) => (
              <option key={t} value={t}>
                {tr(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="im-label sm:col-span-2">
          {tr("ملاحظات")}
          <textarea className="im-input mt-1 min-h-[80px]" value={p.notes ?? ""} onChange={(e) => set("notes", e.target.value || undefined)} />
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
