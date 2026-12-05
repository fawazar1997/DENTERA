"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { BRANCH_NAMES, sinceText, STATUS_NAMES, type Branch, type Patient, type TreatmentStatus } from "@/lib/imaging/types";
import { StatusChip } from "./ui";

/** The patient list: search by name or file number, filter by status and branch, newest change first. */
export function PatientList({
  patients,
  loading,
  selectedId,
  query,
  onQuery,
  onSelect,
  onNew,
  hide,
}: {
  patients: Patient[];
  loading: boolean;
  selectedId?: string;
  query: string;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  hide: boolean;
}) {
  const [status, setStatus] = useState<TreatmentStatus | "">("");
  const [branch, setBranch] = useState<Branch | "">("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients
      .filter((p) => (!status || p.status === status) && (!branch || p.branch === branch))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.fileNo.toLowerCase().includes(q) || p.doctor.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [patients, query, status, branch]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 p-3">
        <button className="im-btn im-btn-primary w-full" onClick={onNew}>
          <Plus className="h-4 w-4" />
          مريض جديد
        </button>
        <label className="relative block">
          <span className="sr-only">بحث</span>
          <Search className="im-muted pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input className="im-input !ps-9" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="اسم المريض أو رقم الملف" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select className="im-input text-sm" value={status} onChange={(e) => setStatus(e.target.value as TreatmentStatus | "")} aria-label="الحالة">
            <option value="">كل الحالات</option>
            {(Object.keys(STATUS_NAMES) as TreatmentStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_NAMES[s]}
              </option>
            ))}
          </select>
          <select className="im-input text-sm" value={branch} onChange={(e) => setBranch(e.target.value as Branch | "")} aria-label="الفرع">
            <option value="">كل الفروع</option>
            {(Object.keys(BRANCH_NAMES) as Branch[]).map((b) => (
              <option key={b} value={b}>
                {BRANCH_NAMES[b]}
              </option>
            ))}
          </select>
        </div>
        <p className="im-muted text-xs">{loading ? "جارٍ التحميل…" : `${shown.length} مريض`}</p>
      </div>
      <ul className="im-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!loading && shown.length === 0 && (
          <li className="im-muted px-3 py-8 text-center text-sm">{patients.length ? "لا نتائج لهذا البحث." : "لا يوجد مرضى بعد. أضف أول مريض من «مريض جديد»."}</li>
        )}
        {shown.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => onSelect(p.id)}
              aria-current={p.id === selectedId ? "true" : undefined}
              className="mb-1 w-full rounded-xl px-3 py-2.5 text-start transition-colors hover:bg-[var(--im-surface-2)] aria-[current=true]:bg-[var(--im-brand-soft)]"
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate font-bold ${hide ? "im-blur" : ""}`}>{p.name}</span>
                <StatusChip status={p.status} />
              </span>
              <span className="im-ink2 mt-0.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate">
                  <span dir="ltr" className={hide ? "im-blur" : ""}>
                    {p.fileNo}
                  </span>{" "}
                  · {p.doctor}
                </span>
                <span className="im-muted whitespace-nowrap">{p.statusSince ? sinceText(p.statusSince) : ""}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
