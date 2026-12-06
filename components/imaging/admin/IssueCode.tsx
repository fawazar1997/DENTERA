"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { KeyRound } from "lucide-react";
import { issueImagingCodeAction, type CodeResult } from "@/lib/imaging/adminActions";
import { CopyField } from "@/components/admin/CopyField";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary" disabled={pending}>
      <KeyRound className="h-4 w-4" />
      {pending ? "…" : label}
    </button>
  );
}

/** Adds a person (or resets someone's code) and shows the new code once. */
export function IssueCode({ locale, id, compact, doctors = [] }: { locale: string; id?: string; compact?: boolean; doctors?: { id: string; name: string }[] }) {
  const [state, action] = useFormState<CodeResult, FormData>(issueImagingCodeAction, {});
  const L = (ar: string, en: string) => (locale === "en" ? en : ar);
  const [role, setRole] = useState("doctor");
  return (
    <div className="space-y-3">
      <form action={action} className={compact ? "" : "grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem_auto] sm:items-end"}>
        <input type="hidden" name="locale" value={locale} />
        {id ? (
          <input type="hidden" name="id" value={id} />
        ) : (
          <>
            <label className="text-xs font-semibold text-ink-600">
              {L("الاسم", "Name")}
              <input name="name" required maxLength={60} className="input mt-1" placeholder={L("د. …", "Dr. …")} />
            </label>
            <label className="text-xs font-semibold text-ink-600">
              {L("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")}
              <input name="nameEn" maxLength={60} dir="ltr" className="input mt-1" placeholder="Dr. …" />
            </label>
            <label className="text-xs font-semibold text-ink-600">
              {L("الدور", "Role")}
              <select name="role" className="input mt-1" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="doctor">{L("طبيب", "Doctor")}</option>
                <option value="assistant">{L("مساعد", "Assistant")}</option>
                <option value="manager">{L("مدير", "Manager")}</option>
              </select>
            </label>
            {role === "assistant" && (
              <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-700 sm:order-last sm:col-span-4">
                <legend className="mb-1 text-xs font-semibold text-ink-600">{L("الأطباء الذين يعمل معهم", "Doctors they work with")}</legend>
                {doctors.length === 0 && <span className="text-xs text-ink-500">{L("أضف طبيباً أولاً.", "Add a doctor first.")}</span>}
                {doctors.map((d) => (
                  <label key={d.id} className="flex items-center gap-1.5">
                    <input type="checkbox" name="doctorIds" value={d.id} />
                    {d.name}
                  </label>
                ))}
              </fieldset>
            )}
          </>
        )}
        {compact ? (
          <button className="btn-outline whitespace-nowrap py-1.5 text-xs">
            <KeyRound className="h-3.5 w-3.5" />
            {L("رمز جديد", "New code")}
          </button>
        ) : (
          <Submit label={id ? L("رمز جديد", "New code") : L("إضافة وإنشاء رمز", "Add and create code")} />
        )}
      </form>
      {state.error === "name" && <p className="text-sm font-bold text-accent-800">{L("اكتب الاسم.", "Enter the name.")}</p>}
      {state.code && (
        <div className="rounded-xl bg-primary-50 p-3 ring-1 ring-primary-200">
          <p className="mb-2 text-sm font-bold text-ink-900">
            {L(`رمز دخول ${state.name}: يظهر مرة واحدة فقط، انسخه وسلّمه له بنفسك.`, `Access code for ${state.name}: shown only once — copy it and hand it over yourself.`)}
          </p>
          <CopyField value={state.code} copyLabel={L("نسخ", "Copy")} copiedLabel={L("تم النسخ", "Copied")} />
        </div>
      )}
    </div>
  );
}
