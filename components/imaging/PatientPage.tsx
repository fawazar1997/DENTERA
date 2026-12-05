"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarPlus, ChevronDown, Expand, EyeOff, Eye, Minimize, Pencil, Trash2 } from "lucide-react";
import type { Repo } from "@/lib/imaging/client/repo";
import { RepoError } from "@/lib/imaging/client/repo";
import { BRANCH_NAMES, showDate, sinceText, STATUS_NAMES, VISIT_TYPE_NAMES, type Patient, type StoredFile, type TreatmentStatus, type Visit } from "@/lib/imaging/types";
import { errorText, StatusChip, useConfirm, useToast } from "./ui";
import { PatientForm } from "./PatientForm";
import { VisitForm } from "./VisitForm";

export type VisitTab = "files" | "slots" | "xrays" | "scans" | "ceph";
export const VISIT_TABS: { id: VisitTab; name: string }[] = [
  { id: "files", name: "الملفات" },
  { id: "slots", name: "الخانات" },
  { id: "xrays", name: "الأشعة" },
  { id: "scans", name: "المسح ثلاثي الأبعاد" },
  // «التحليل» (ceph analysis) is postponed; its geometry is in lib/imaging/ceph and tested.
];

/** "14 شهراً" between two YYYY-MM-DD dates. */
function spanText(from: string, to: string): string {
  const days = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400_000));
  if (days < 31) return days === 1 ? "يوم واحد" : days === 2 ? "يومان" : `${days} ${days <= 10 ? "أيام" : "يوماً"}`;
  const m = Math.round(days / 30.44);
  return m === 1 ? "شهر واحد" : m === 2 ? "شهران" : `${m} ${m <= 10 ? "أشهر" : "شهراً"}`;
}

export type PatientContext = {
  repo: Repo;
  patient: Patient;
  visits: Visit[];
  files: StoredFile[];
  visit?: Visit;
  hide: boolean;
  reloadFiles: () => Promise<void>;
};

/** The patient's page: header, the visits timeline, and the selected visit's tabs. */
export function PatientPage({
  repo,
  patientId,
  visitId,
  tab,
  hide,
  onHide,
  doctors,
  onNavigate,
  onPatientChanged,
  onPatientDeleted,
  filesVersion,
  renderTab,
  renderActions,
}: {
  repo: Repo;
  patientId: string;
  visitId?: string;
  tab: VisitTab;
  hide: boolean;
  onHide: (v: boolean) => void;
  doctors: string[];
  onNavigate: (to: { v?: string; t?: VisitTab }) => void;
  onPatientChanged: (p: Patient) => void;
  onPatientDeleted: (id: string) => void;
  /** Changes when an upload for this patient finished (files are reloaded). */
  filesVersion: number;
  renderTab: (tab: VisitTab, ctx: PatientContext) => ReactNode;
  renderActions?: (ctx: PatientContext) => ReactNode;
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [visitForm, setVisitForm] = useState<Visit | "new" | null>(null);
  const [statusMenu, setStatusMenu] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [full, setFull] = useState(false);

  const reloadFiles = useCallback(async () => setFiles(await repo.listFiles(patientId)), [repo, patientId]);
  useEffect(() => {
    let alive = true;
    setPatient(null);
    setError(null);
    Promise.all([repo.getPatient(patientId), repo.listVisits(patientId), repo.listFiles(patientId)])
      .then(([p, v, f]) => {
        if (!alive) return;
        setPatient(p);
        setVisits(v);
        setFiles(f);
      })
      .catch((e) => alive && setError(errorText(e instanceof RepoError ? e.code : "")));
    return () => {
      alive = false;
    };
  }, [repo, patientId]);
  useEffect(() => {
    if (filesVersion) void reloadFiles().catch(() => undefined);
  }, [filesVersion, reloadFiles]);

  const visit = visits.find((v) => v.id === visitId) ?? visits[visits.length - 1];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of files) if (f.kind === "photo" || f.kind === "xray") m.set(f.visitId, (m.get(f.visitId) ?? 0) + 1);
    return m;
  }, [files]);

  useEffect(() => {
    const exit = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", exit);
    return () => document.removeEventListener("fullscreenchange", exit);
  }, []);

  if (error) return <p className="im-card m-4 p-6 text-center">{error}</p>;
  if (!patient) return <p className="im-muted p-8 text-center">جارٍ تحميل ملف المريض…</p>;

  const ctx: PatientContext = { repo, patient, visits, files, visit, hide, reloadFiles };
  const savePatient = async (p: Patient) => {
    try {
      const saved = await repo.updatePatient(p);
      setPatient(saved);
      onPatientChanged(saved);
      return null;
    } catch (e) {
      return errorText(e instanceof RepoError ? e.code : "");
    }
  };
  const setStatus = async (s: TreatmentStatus) => {
    setStatusMenu(false);
    if (s === patient.status) return;
    const err = await savePatient({ ...patient, status: s });
    if (err) toast(err, "error");
    else toast(`الحالة الآن: ${STATUS_NAMES[s]}`);
  };
  const removePatient = async () => {
    const ok = await confirm({
      title: "حذف المريض",
      text: "يُنقل مجلد المريض بكل زياراته وملفاته إلى سلة Google Drive (يمكن استرجاعه خلال 30 يوماً).",
      ok: "حذف",
      danger: true,
      typeToConfirm: patient.fileNo,
    });
    if (!ok) return;
    try {
      await repo.deletePatient(patient.id, patient.fileNo);
      toast("تم نقل المريض إلى سلة Drive.");
      onPatientDeleted(patient.id);
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };
  const saveVisit = async (v: Visit) => {
    try {
      const saved = visitForm === "new" ? await repo.createVisit(v) : await repo.updateVisit(v);
      const next = [...visits.filter((x) => x.id !== saved.id), saved].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
      setVisits(next);
      setVisitForm(null);
      onNavigate({ v: saved.id });
      onPatientChanged({ ...patient, updatedAt: new Date().toISOString() });
      return null;
    } catch (e) {
      return errorText(e instanceof RepoError ? e.code : "");
    }
  };
  const removeVisit = async (v: Visit) => {
    const ok = await confirm({ title: "حذف الزيارة", text: `تُنقل زيارة «${v.label}» (${showDate(v.date)}) بكل ملفاتها إلى سلة Google Drive.`, ok: "حذف", danger: true });
    if (!ok) return;
    try {
      await repo.deleteVisit(patient.id, v.id);
      setVisits((x) => x.filter((y) => y.id !== v.id));
      setFiles((x) => x.filter((f) => f.visitId !== v.id));
      onNavigate({ v: undefined });
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const first = visits[0]?.date;
  const last = visits[visits.length - 1]?.date;

  return (
    <div className="space-y-4 p-3 sm:p-5">
      {/* Header */}
      <section className="im-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className={`text-xl font-extrabold sm:text-2xl ${hide ? "im-blur" : ""}`}>{patient.name}</h1>
            <p className="im-ink2 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span>
                رقم الملف{" "}
                <b dir="ltr" className={hide ? "im-blur" : ""}>
                  {patient.fileNo}
                </b>
              </span>
              <span>{patient.doctor}</span>
              <span>{BRANCH_NAMES[patient.branch]}</span>
              <span className="relative">
                <button className="inline-flex items-center gap-1" onClick={() => setStatusMenu((x) => !x)} aria-haspopup="menu" aria-expanded={statusMenu} aria-label="تغيير الحالة">
                  <StatusChip status={patient.status} />
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {statusMenu && (
                  <span role="menu" className="im-card absolute start-0 top-8 z-20 flex w-40 flex-col p-1 shadow-lg">
                    {(Object.keys(STATUS_NAMES) as TreatmentStatus[]).map((s) => (
                      <button key={s} role="menuitem" className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]" onClick={() => void setStatus(s)}>
                        {STATUS_NAMES[s]}
                      </button>
                    ))}
                  </span>
                )}
              </span>
            </p>
            <p className="im-muted mt-1 text-xs">
              في هذه المرحلة {patient.statusSince ? sinceText(patient.statusSince) : "—"}
              {first && last && first !== last && <> · مدة العلاج {spanText(first, last)} (من أول زيارة إلى آخرها)</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {renderActions?.(ctx)}
            <button className="im-icon-btn" onClick={() => onHide(!hide)} aria-label={hide ? "إظهار التفاصيل" : "إخفاء التفاصيل"} title={hide ? "إظهار التفاصيل" : "إخفاء التفاصيل"}>
              {hide ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
            <button className="im-icon-btn" onClick={toggleFull} aria-label="ملء الشاشة" title="ملء الشاشة">
              {full ? <Minimize className="h-5 w-5" /> : <Expand className="h-5 w-5" />}
            </button>
            <button className="im-icon-btn" onClick={() => setEditing(true)} aria-label="تعديل المريض" title="تعديل">
              <Pencil className="h-5 w-5" />
            </button>
            <button className="im-icon-btn" onClick={() => void removePatient()} aria-label="حذف المريض" title="حذف" style={{ color: "var(--im-bad)" }}>
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </div>
        {patient.notes && <p className="im-ink2 mt-3 whitespace-pre-line rounded-lg bg-[var(--im-surface-2)] px-3 py-2 text-sm">{patient.notes}</p>}
      </section>

      {/* Visits timeline */}
      <nav className="im-card im-scroll flex items-center gap-1 overflow-x-auto p-1.5" aria-label="الزيارات">
        {visits.map((v) => (
          <button key={v.id} role="tab" aria-selected={v.id === visit?.id} className="im-tab flex flex-col items-center justify-center leading-tight" onClick={() => onNavigate({ v: v.id })}>
            <span>{v.label}</span>
            <span className="text-[11px] font-normal opacity-80" dir="ltr">
              {showDate(v.date)}
            </span>
          </button>
        ))}
        <button className="im-btn im-btn-sm ms-auto flex-shrink-0" onClick={() => setVisitForm("new")}>
          <CalendarPlus className="h-4 w-4" />
          زيارة جديدة
        </button>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Visits list */}
        <aside className="im-card h-fit p-2">
          <button className="flex w-full items-center justify-between px-2 py-2 text-sm font-bold" onClick={() => setListOpen((x) => !x)} aria-expanded={listOpen}>
            الزيارات ({visits.length})
            <ChevronDown className={`h-4 w-4 transition-transform ${listOpen ? "rotate-180" : ""}`} />
          </button>
          {listOpen && (
            <ul className="space-y-1">
              {visits.length === 0 && <li className="im-muted px-2 py-3 text-xs">لا توجد زيارات بعد.</li>}
              {[...visits].reverse().map((v) => (
                <li key={v.id} className={`group flex items-center gap-1 rounded-lg ${v.id === visit?.id ? "bg-[var(--im-brand-soft)]" : "hover:bg-[var(--im-surface-2)]"}`}>
                  <button className="min-w-0 flex-1 px-2 py-2 text-start" onClick={() => onNavigate({ v: v.id })}>
                    <span className="block truncate text-sm font-semibold">
                      {VISIT_TYPE_NAMES[v.type]} · {v.label}
                    </span>
                    <span className="im-muted block text-xs">
                      <span dir="ltr">{showDate(v.date)}</span> · {counts.get(v.id) ?? 0} صورة
                    </span>
                  </button>
                  <button className="im-icon-btn !h-9 !w-9 opacity-60 group-hover:opacity-100" onClick={() => setVisitForm(v)} aria-label={`تعديل ${v.label}`}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button className="im-icon-btn !h-9 !w-9 opacity-60 group-hover:opacity-100" onClick={() => void removeVisit(v)} aria-label={`حذف ${v.label}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* The visit */}
        <section className="min-w-0">
          {!visit ? (
            <div className="im-card flex flex-col items-center gap-3 px-6 py-12 text-center">
              <p className="font-bold">لا توجد زيارات لهذا المريض بعد</p>
              <p className="im-muted text-sm">أضف أول زيارة (السجلات قبل العلاج) لتبدأ برفع الصور والأشعة.</p>
              <button className="im-btn im-btn-primary" onClick={() => setVisitForm("new")}>
                <CalendarPlus className="h-4 w-4" />
                زيارة جديدة
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <nav className="im-card im-scroll flex max-w-full gap-1 overflow-x-auto p-1.5" role="tablist">
                  {VISIT_TABS.map((t) => {
                    const n = t.id === "files" ? files.filter((f) => f.visitId === visit.id && f.kind !== "report" && f.kind !== "tracing" && f.kind !== "post").length : t.id === "scans" ? files.filter((f) => f.visitId === visit.id && (f.kind === "scan" || f.kind === "studyModel")).length : null;
                    return (
                      <button key={t.id} role="tab" aria-selected={t.id === tab} className="im-tab" onClick={() => onNavigate({ t: t.id })}>
                        {t.name}
                        {n !== null && <span className="ms-1 text-xs opacity-75">({n})</span>}
                      </button>
                    );
                  })}
                </nav>
                {visit.notes && <p className="im-muted text-xs">{visit.notes}</p>}
              </div>
              {renderTab(tab, ctx)}
            </div>
          )}
        </section>
      </div>

      {editing && (
        <PatientForm
          patient={patient}
          doctors={doctors}
          onClose={() => setEditing(false)}
          onSave={async (p) => {
            const err = await savePatient(p);
            if (!err) setEditing(false);
            return err;
          }}
        />
      )}
      {visitForm && <VisitForm patientId={patient.id} visit={visitForm === "new" ? undefined : visitForm} count={visits.length} onClose={() => setVisitForm(null)} onSave={saveVisit} />}
    </div>
  );
}
