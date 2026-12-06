"use client";

import { patientDoctor } from "@/lib/imaging/client/doctors";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Archive,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  Expand,
  Images,
  Minimize,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { DoctorRef, Repo } from "@/lib/imaging/client/repo";
import { RepoError } from "@/lib/imaging/client/repo";
import {
  BRANCH_NAMES,
  initials,
  showDate,
  sinceText,
  STATUS_NAMES,
  today,
  VISIT_TYPE_NAMES,
  type Patient,
  type StoredFile,
  type TreatmentStatus,
  type Visit,
  visitLabel,
} from "@/lib/imaging/types";
import { errorText, useConfirm, useDismiss, useToast } from "./ui";
import { PatientForm } from "./PatientForm";
import { VisitForm } from "./VisitForm";
import { Switch } from "./PatientsPage";
import { exportPatientZip } from "./exportZip";
import { isEn, tr } from "@/lib/imaging/lang";

export type VisitTab = "files" | "slots" | "xrays" | "scans" | "ceph";
export const VISIT_TABS: { id: VisitTab; name: string }[] = [
  { id: "files", name: tr("الملفات") },
  { id: "slots", name: tr("الخانات") },
  { id: "xrays", name: tr("الأشعة") },
  { id: "scans", name: tr("المسح ثلاثي الأبعاد") },
  // «التحليل» (ceph analysis) is postponed; its geometry is in lib/imaging/ceph and tested.
];

/** "14 شهراً" between two YYYY-MM-DD dates. */
function spanText(from: string, to: string): string {
  const days = Math.max(
    0,
    Math.round((Date.parse(to) - Date.parse(from)) / 86400_000),
  );
  if (days < 31)
    return days === 1
      ? tr("يوم واحد")
      : days === 2
        ? tr("يومان")
        : `${days} ${days <= 10 ? tr("أيام") : tr("يوماً")}`;
  const m = Math.round(days / 30.44);
  return m === 1
    ? tr("شهر واحد")
    : m === 2
      ? tr("شهران")
      : `${m} ${m <= 10 ? tr("أشهر") : tr("شهراً")}`;
}

export type PatientContext = {
  repo: Repo;
  patient: Patient;
  visits: Visit[];
  files: StoredFile[];
  visit?: Visit;
  hide: boolean;
  reloadFiles: () => Promise<void>;
  /** Opens the visit tab (e.g. «فتح الأشعة»). */
  goTab: (t: VisitTab) => void;
};

/** The patient's page: a header bar, the visits / posts column, and the visit's tabs. */
export function PatientPage({
  repo,
  patientId,
  visitId,
  tab,
  hide,
  onHide,
  doctors,
  caseTypes,
  onBack,
  onNavigate,
  onPatientChanged,
  onPatientDeleted,
  filesVersion,
  renderTab,
  renderActions,
  renderPosts,
}: {
  repo: Repo;
  patientId: string;
  visitId?: string;
  tab: VisitTab;
  hide: boolean;
  onHide: (v: boolean) => void;
  doctors: DoctorRef[];
  caseTypes: string[];
  onBack: () => void;
  onNavigate: (to: { v?: string; t?: VisitTab }) => void;
  onPatientChanged: (p: Patient) => void;
  onPatientDeleted: (id: string) => void;
  filesVersion: number;
  renderTab: (tab: VisitTab, ctx: PatientContext) => ReactNode;
  renderActions?: (ctx: PatientContext) => ReactNode;
  renderPosts?: (ctx: PatientContext) => ReactNode;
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
  const statusRef = useRef<HTMLSpanElement>(null);
  const closeStatus = useCallback(() => setStatusMenu(false), []);
  useDismiss(statusMenu, closeStatus, statusRef);
  const [side, setSide] = useState<"visits" | "posts">("visits");
  const [collapsed, setCollapsed] = useState(false);
  // Phones: the visits are a bar (a list to pick from); the posts open below it on demand.
  const [mobilePosts, setMobilePosts] = useState(false);
  const [full, setFull] = useState(false);

  const reloadFiles = useCallback(
    async () => setFiles(await repo.listFiles(patientId)),
    [repo, patientId],
  );
  useEffect(() => {
    let alive = true;
    setPatient(null);
    setError(null);
    Promise.all([
      repo.getPatient(patientId),
      repo.listVisits(patientId),
      repo.listFiles(patientId),
    ])
      .then(([p, v, f]) => {
        if (!alive) return;
        setPatient(p);
        setVisits(v);
        setFiles(f);
      })
      .catch(
        (e) =>
          alive && setError(errorText(e instanceof RepoError ? e.code : "")),
      );
    return () => {
      alive = false;
    };
  }, [repo, patientId]);
  useEffect(() => {
    if (filesVersion) void reloadFiles().catch(() => undefined);
  }, [filesVersion, reloadFiles]);
  useEffect(() => {
    const exit = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", exit);
    return () => document.removeEventListener("fullscreenchange", exit);
  }, []);

  const visit =
    visits.find((v) => v.id === visitId) ?? visits[visits.length - 1];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of files)
      if (f.kind === "photo" || f.kind === "xray")
        m.set(f.visitId, (m.get(f.visitId) ?? 0) + 1);
    return m;
  }, [files]);

  if (error)
    return (
      <div className="p-6">
        <button className="im-btn im-btn-sm" onClick={onBack}>
          <ArrowRight className="h-4 w-4 ltr:-scale-x-100" />
          {tr("المرضى")}
        </button>
        <p className="im-card mt-4 p-6 text-center">{error}</p>
      </div>
    );
  if (!patient)
    return <p className="im-muted p-8 text-center">{tr("جارٍ تحميل ملف المريض…")}</p>;

  const ctx: PatientContext = {
    repo,
    patient,
    visits,
    files,
    visit,
    hide,
    reloadFiles,
    goTab: (t) => onNavigate({ t }),
  };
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
    else toast(tr("الحالة الآن: {0}", STATUS_NAMES[s]));
  };
  const removePatient = async () => {
    const ok = await confirm({
      title: tr("حذف المريض"),
      text: tr("يُنقل مجلد المريض بكل زياراته وملفاته إلى سلة Google Drive (يمكن استرجاعه خلال 30 يوماً)."),
      ok: tr("حذف"),
      danger: true,
      typeToConfirm: patient.fileNo,
    });
    if (!ok) return;
    try {
      await repo.deletePatient(patient.id, patient.fileNo);
      toast(tr("تم نقل المريض إلى سلة Drive."));
      onPatientDeleted(patient.id);
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };
  const saveVisit = async (v: Visit) => {
    try {
      const isNew = visitForm === "new";
      const saved = isNew
        ? await repo.createVisit(v)
        : await repo.updateVisit(v);
      setVisits((list) =>
        [...list.filter((x) => x.id !== saved.id), saved].sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            a.createdAt.localeCompare(b.createdAt),
        ),
      );
      setVisitForm(null);
      onNavigate({ v: saved.id });
      // The first records visit moves a consultation into treatment.
      if (
        isNew &&
        saved.type === "records" &&
        patient.status === "registration"
      )
        await savePatient({ ...patient, status: "active" });
      else
        onPatientChanged({ ...patient, updatedAt: new Date().toISOString() });
      return null;
    } catch (e) {
      return errorText(e instanceof RepoError ? e.code : "");
    }
  };
  const removeVisit = async (v: Visit) => {
    const ok = await confirm({
      title: tr("حذف الزيارة"),
      text: tr("تُنقل زيارة «{0}» ({1}) بكل ملفاتها إلى سلة Google Drive.", visitLabel(v.label), showDate(v.date)),
      ok: tr("حذف"),
      danger: true,
    });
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
  const step = (d: number) => {
    const i = visits.findIndex((v) => v.id === visit?.id);
    const next = visits[i + d];
    if (next) onNavigate({ v: next.id });
  };
  const exportZip = async () => {
    toast(tr("جارٍ تجهيز ملف المريض…"));
    try {
      const blob = await exportPatientZip(repo, patient, visits, files, () => undefined);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = tr("ملف-{0}.zip", patient.fileNo);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void document.documentElement
        .requestFullscreen?.()
        .catch(() => undefined);
  };
  const first = visits[0]?.date;
  const last = visits[visits.length - 1]?.date;
  const blur = hide ? "im-blur" : "";

  return (
    <div className="space-y-3 p-3 sm:p-4">
      {/* Header bar */}
      <header className="im-card flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
        <button className="im-btn im-btn-sm !border-0" onClick={onBack}>
          <ArrowRight className="h-4 w-4 ltr:-scale-x-100" />
          {tr("المرضى")}
        </button>
        <span className="h-8 w-px" style={{ background: "var(--im-line)" }} />
        <span className="im-avatar">
          {hide ? "••" : initials(patient.name)}
        </span>
        <span className="min-w-0">
          <span className={`block truncate font-extrabold ${blur}`}>
            {patient.name}
          </span>
          <span className="im-muted block text-xs">
            {tr("رقم الملف:")}{" "}
            <span dir="ltr" className={blur}>
              {patient.fileNo}
            </span>
            {patient.gender && ` • ${patient.gender === "m" ? tr("ذكر") : tr("أنثى")}`}{" "}
            • {patientDoctor(patient)} • {BRANCH_NAMES[patient.branch]}
            {patient.caseType && ` • ${tr(patient.caseType)}`}
          </span>
        </span>
        <span className="ms-auto flex flex-wrap items-center gap-2">
          <span className="relative" ref={statusRef}>
            <button
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm hover:bg-[var(--im-surface-2)]"
              onClick={() => setStatusMenu((x) => !x)}
              aria-haspopup="menu"
              aria-expanded={statusMenu}
              aria-label={tr("تغيير الحالة")}
            >
              <span className={`im-dot im-dot-${patient.status}`} />
              <b>{STATUS_NAMES[patient.status]}</b>
              <span
                className="im-muted text-xs"
                title={
                  patient.statusSince ? sinceText(patient.statusSince) : ""
                }
              >
                · <span dir="ltr">{showDate(patient.statusSince)}</span>
              </span>
            </button>
            {statusMenu && (
              <span
                role="menu"
                className="im-card absolute start-0 top-9 z-30 flex w-40 flex-col p-1 shadow-xl"
              >
                {(Object.keys(STATUS_NAMES) as TreatmentStatus[]).map((s) => (
                  <button
                    key={s}
                    role="menuitem"
                    className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]"
                    onClick={() => void setStatus(s)}
                  >
                    {STATUS_NAMES[s]}
                  </button>
                ))}
              </span>
            )}
          </span>
          <button
            className="im-icon-btn !h-8 !w-8"
            onClick={() => void exportZip()}
            aria-label={tr("تصدير ملف المريض")}
            title={tr("تصدير ملف المريض (zip)")}
          >
            <Archive className="h-4 w-4" />
          </button>
          <button
            className="im-icon-btn !h-8 !w-8"
            onClick={() => setEditing(true)}
            aria-label={tr("تعديل المريض")}
            title={tr("تعديل")}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            className="im-icon-btn !h-8 !w-8"
            onClick={() => void removePatient()}
            aria-label={tr("حذف المريض")}
            title={tr("حذف")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <span className="h-6 w-px" style={{ background: "var(--im-line)" }} />
          <Switch on={hide} onChange={onHide} label={tr("إخفاء التفاصيل")} />
        </span>
      </header>

      <div
        className={`grid gap-3 ${collapsed ? "lg:grid-cols-[3.5rem_minmax(0,1fr)]" : "lg:grid-cols-[16.5rem_minmax(0,1fr)]"}`}
      >
        {/* Phones: the visit bar. */}
        <div className="im-card flex items-center gap-1.5 p-2 lg:hidden">
          <select
            className="im-input !h-9 min-w-0 flex-1 !px-2.5 text-[13px] font-bold"
            value={visit?.id ?? ""}
            onChange={(e) => (setMobilePosts(false), onNavigate({ v: e.target.value }))}
            aria-label={tr("الزيارة")}
          >
            {visits.length === 0 && <option value="">{tr("لا توجد زيارات بعد.")}</option>}
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {visitLabel(v.label)} · {showDate(v.date).slice(2)}
              </option>
            ))}
          </select>
          <button className="im-icon-btn !h-9 !w-9 border" style={{ borderColor: "var(--im-line)" }} onClick={() => setVisitForm("new")} aria-label={tr("زيارة جديدة")} title={tr("زيارة جديدة")}>
            <Plus className="h-4 w-4" />
          </button>
          {visit && (
            <>
              <button className="im-icon-btn !h-9 !w-8" onClick={() => setVisitForm(visit)} aria-label={tr("تعديل {0}", visitLabel(visit.label))}>
                <Pencil className="h-4 w-4" />
              </button>
              <button className="im-icon-btn !h-9 !w-8" onClick={() => void removeVisit(visit)} aria-label={tr("حذف {0}", visitLabel(visit.label))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            className={`im-icon-btn !h-9 !w-9 border ${mobilePosts ? "!bg-[var(--im-brand-soft)]" : ""}`}
            style={{ borderColor: "var(--im-line)" }}
            onClick={() => (setSide("posts"), setMobilePosts(!mobilePosts))}
            aria-pressed={mobilePosts}
            aria-label={tr("المنشورات")}
            title={tr("المنشورات")}
          >
            <Images className="h-4 w-4" />
          </button>
        </div>
        {/* Visits / posts */}
        {collapsed ? (
          <aside className="im-card hidden h-fit flex-col items-center gap-1 py-2 lg:flex">
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => (setSide("visits"), setCollapsed(false))}
              aria-label={tr("الزيارات")}
            >
              <CalendarDays className="h-5 w-5" />
            </button>
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => (setSide("posts"), setCollapsed(false))}
              aria-label={tr("المنشورات")}
            >
              <Images className="h-5 w-5" />
            </button>
            <span
              className="my-1 h-px w-8"
              style={{ background: "var(--im-line)" }}
            />
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => setVisitForm("new")}
              aria-label={tr("زيارة جديدة")}
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => step(-1)}
              aria-label={tr("الزيارة السابقة")}
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => step(1)}
              aria-label={tr("الزيارة التالية")}
            >
              <ChevronDown className="h-5 w-5" />
            </button>
            <button
              className="im-icon-btn !h-8 !w-8"
              onClick={() => setCollapsed(false)}
              aria-label={tr("توسيع")}
            >
              <ChevronsLeft className="h-5 w-5 ltr:-scale-x-100" />
            </button>
          </aside>
        ) : (
          <aside className={`im-card h-fit p-2.5 lg:block ${mobilePosts ? "" : "hidden"}`}>
            <div className="im-seg" role="tablist">
              <button
                role="tab"
                aria-selected={side === "visits"}
                onClick={() => setSide("visits")}
              >
                {tr("الزيارات ({0})", visits.length)}
              </button>
              <button
                role="tab"
                aria-selected={side === "posts"}
                onClick={() => setSide("posts")}
              >
                {tr("المنشورات")}
              </button>
            </div>
            {side === "visits" ? (
              <>
                <div
                  className="mt-2 flex items-center gap-0.5 border-b pb-2"
                  style={{ borderColor: "var(--im-line)" }}
                >
                  <button
                    className="im-icon-btn !h-8 !w-8"
                    onClick={() => setVisitForm("new")}
                    aria-label={tr("زيارة جديدة")}
                    title={tr("زيارة جديدة")}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    className="im-icon-btn !h-8 !w-8"
                    onClick={() => step(-1)}
                    aria-label={tr("الزيارة السابقة")}
                    title={tr("السابقة")}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    className="im-icon-btn !h-8 !w-8"
                    onClick={() => step(1)}
                    aria-label={tr("الزيارة التالية")}
                    title={tr("التالية")}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    className="im-icon-btn !h-8 !w-8"
                    onClick={() => setCollapsed(true)}
                    aria-label={tr("طي القائمة")}
                    title={tr("طي")}
                  >
                    <ChevronsRight className="h-4 w-4 ltr:-scale-x-100" />
                  </button>
                </div>
                <ul className="mt-2 space-y-1">
                  {visits.length === 0 && (
                    <li className="im-muted px-2 py-3 text-xs">
                      {tr("لا توجد زيارات بعد.")}
                    </li>
                  )}
                  {visits.map((v) => {
                    const on = v.id === visit?.id;
                    return (
                      <li
                        key={v.id}
                        className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 ${on ? "bg-[var(--im-surface-2)]" : "hover:bg-[var(--im-surface-2)]"}`}
                      >
                        <span
                          className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border-2"
                          style={{
                            borderColor: on
                              ? "var(--im-brand)"
                              : "var(--im-line)",
                          }}
                        >
                          {on && (
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ background: "var(--im-brand)" }}
                            />
                          )}
                        </span>
                        <button
                          className="min-w-0 flex-1 text-start"
                          onClick={() => onNavigate({ v: v.id })}
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold">
                              {visitLabel(v.label)}
                            </span>
                            <span className="im-chip !px-1.5 !py-0 text-[10px]">
                              {counts.get(v.id) ?? 0} {tr("صور")}
                            </span>
                          </span>
                          <span className="im-muted block text-[11px]">
                            {VISIT_TYPE_NAMES[v.type]} •{" "}
                            <span dir="ltr">{showDate(v.date)}</span>
                          </span>
                        </button>
                        <button
                          className="im-icon-btn !h-8 !w-8 opacity-70 group-hover:opacity-100"
                          onClick={() => setVisitForm(v)}
                          aria-label={tr("تعديل {0}", visitLabel(v.label))}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="im-icon-btn !h-8 !w-8 opacity-70 group-hover:opacity-100"
                          onClick={() => void removeVisit(v)}
                          aria-label={tr("حذف {0}", visitLabel(v.label))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {first && last && first !== last && (
                  <p
                    className="im-muted mt-2 border-t px-2 pt-2 text-[11px]"
                    style={{ borderColor: "var(--im-line)" }}
                  >
                    {tr("مدة العلاج {0}", spanText(first, last))}
                  </p>
                )}
              </>
            ) : (
              <div className="mt-2">
                {renderPosts ? (
                  renderPosts(ctx)
                ) : (
                  <p className="im-muted px-2 py-4 text-xs">
                    {tr("لا توجد منشورات بعد.")}
                  </p>
                )}
              </div>
            )}
          </aside>
        )}

        {/* The visit */}
        <section className="im-card min-w-0 p-3">
          {!visit ? (
            <div className="im-dashed flex flex-col items-center gap-3 px-6 py-14 text-center">
              <CalendarDays className="im-muted h-9 w-9" />
              <p className="font-bold">{tr("لا توجد زيارات لهذا المريض بعد")}</p>
              <p className="im-muted max-w-sm text-sm">
                {tr("أضف أول زيارة (استشارة، أو سجلات قبل العلاج) لتبدأ برفع الصور")}
                {tr("والأشعة والمسح.")}
              </p>
              <button
                className="im-btn im-btn-primary"
                onClick={() => setVisitForm("new")}
              >
                <Plus className="h-4 w-4" />
                {tr("زيارة جديدة")}
              </button>
            </div>
          ) : (
            <>
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
                style={{ borderColor: "var(--im-line)" }}
              >
                <div
                  className="im-seg im-scroll w-full max-w-full overflow-x-auto sm:w-auto [&>button]:flex-1 [&>button]:whitespace-nowrap sm:[&>button]:flex-none"
                  role="tablist"
                >
                  {VISIT_TABS.map((t) => {
                    const n =
                      t.id === "files"
                        ? files.filter(
                            (f) => f.visitId === visit.id && f.kind !== "post",
                          ).length
                        : t.id === "scans"
                          ? files.filter(
                              (f) =>
                                f.visitId === visit.id &&
                                (f.kind === "scan" ||
                                  f.kind === "studyModel") &&
                                !f.original,
                            ).length
                          : null;
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        aria-selected={t.id === tab}
                        onClick={() => onNavigate({ t: t.id })}
                      >
                        {t.id === "scans" ? (
                          <>
                            <span className="me-1 sm:hidden">3D</span>
                            <span className="hidden sm:inline">{t.name}</span>
                          </>
                        ) : (
                          t.name
                        )}
                        {n !== null && <span className="im-count">{n}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                  <button
                    className="im-icon-btn !hidden !h-8 !w-8 border sm:!inline-flex"
                    style={{ borderColor: "var(--im-line)" }}
                    onClick={toggleFull}
                    aria-label={tr("ملء الشاشة")}
                    title={tr("ملء الشاشة")}
                  >
                    {full ? (
                      <Minimize className="h-4 w-4" />
                    ) : (
                      <Expand className="h-4 w-4" />
                    )}
                  </button>
                  {renderActions?.(ctx)}
                </div>
              </div>
              <div className="pt-3">{renderTab(tab, ctx)}</div>
            </>
          )}
        </section>
      </div>

      {editing && (
        <PatientForm
          patient={patient}
          doctors={doctors}
          caseTypes={caseTypes}
          onClose={() => setEditing(false)}
          onSave={async (p) => {
            const err = await savePatient(p);
            if (!err) setEditing(false);
            return err;
          }}
        />
      )}
      {visitForm && (
        <VisitForm
          patientId={patient.id}
          visit={visitForm === "new" ? undefined : visitForm}
          count={visits.length}
          onClose={() => setVisitForm(null)}
          onSave={saveVisit}
        />
      )}
    </div>
  );
}

export { today };
