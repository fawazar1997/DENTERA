"use client";

import { doctorLabel, patientDoctor } from "@/lib/imaging/client/doctors";
import { useCallback, useMemo, useRef, useState } from "react";
import type { UploadQueue } from "@/lib/imaging/client/uploads";
import { createSampleData } from "./seed";
import {
  ArrowUpDown,
  ChevronLeft,
  Eye,
  FileUp,
  Filter,
  FlaskConical,
  Plus,
  Search,
  Tag,
} from "lucide-react";
import { readSpreadsheet } from "@/lib/spreadsheet";
import {
  BRANCH_NAMES,
  doctorKey,
  inTreatment,
  initials,
  showDate,
  STATUS_NAMES,
  type Branch,
  type Patient,
  type TreatmentStatus,
} from "@/lib/imaging/types";
import type { DoctorRef, Repo } from "@/lib/imaging/client/repo";
import { RepoError } from "@/lib/imaging/client/repo";
import { errorText, Modal, useDismiss, useToast } from "./ui";
import { tr } from "@/lib/imaging/lang";

type Sort = "updated" | "name" | "fileNo" | "since";
const SORTS: Record<Sort, string> = {
  updated: tr("آخر تحديث"),
  since: tr("تاريخ الحالة"),
  name: tr("الاسم"),
  fileNo: tr("رقم الملف"),
};

export function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      className="flex items-center gap-2 text-sm font-semibold"
      onClick={() => onChange(!on)}
      role="switch"
      aria-checked={on}
    >
      <span className="im-switch" aria-checked={on} />
      <Eye className="h-4 w-4" />
      <span className="im-ink2">{label}</span>
    </button>
  );
}

/** «المرضى»: treatment and consultations, search, status, sort, case types, import. */
export function PatientsPage({
  repo,
  patients,
  loading,
  caseTypes,
  onCaseTypes,
  hide,
  onHide,
  onOpen,
  onNew,
  onPatientChanged,
  onImported,
  queue,
  doctors = [],
}: {
  queue?: UploadQueue;
  /** The doctors whose patients this person sees (a filter when there are several). */
  doctors?: DoctorRef[];
  repo: Repo;
  patients: Patient[];
  loading: boolean;
  caseTypes: string[];
  onCaseTypes: (list: string[]) => void;
  hide: boolean;
  onHide: (v: boolean) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onPatientChanged: (p: Patient) => void;
  onImported: () => void;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<"treatment" | "consult">("treatment");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TreatmentStatus | "">("");
  const [branch, setBranch] = useState<Branch | "">("");
  const [doctor, setDoctor] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [caseType, setCaseType] = useState("");
  const [menu, setMenu] = useState<"status" | "sort" | null>(null);
  const [tagFor, setTagFor] = useState<string | null>(null);
  // Menus close on a tap outside them or Esc.
  const statusRef = useRef<HTMLSpanElement>(null);
  const sortRef = useRef<HTMLSpanElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeTag = useCallback(() => setTagFor(null), []);
  useDismiss(menu === "status", closeMenu, statusRef);
  useDismiss(menu === "sort", closeMenu, sortRef);
  useDismiss(tagFor !== null, closeTag, tagRef);
  const [addingType, setAddingType] = useState(false);
  const [importing, setImporting] = useState(false);

  const inTab = (p: Patient) =>
    tab === "treatment" ? inTreatment(p) : !inTreatment(p);
  const counts = {
    treatment: patients.filter(inTreatment).length,
    consult: patients.filter((p) => !inTreatment(p)).length,
  };
  const base = patients.filter(inTab);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = base
      .filter(
        (p) =>
          (!status || p.status === status) &&
          (!branch || p.branch === branch) &&
          (!doctor || (p.doctorId ? p.doctorId === doctor : doctorKey(p.doctor) === doctorKey(doctors.find((d) => d.id === doctor)?.name ?? ""))) &&
          (!caseType || p.caseType === caseType),
      )
      .filter(
        (p) =>
          !q ||
          [p.name, p.fileNo, p.doctor, patientDoctor(p), p.caseType ?? "", tr(p.caseType ?? "")].some((x) =>
            x.toLowerCase().includes(q),
          ),
      );
    const by: Record<Sort, (a: Patient, b: Patient) => number> = {
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      since: (a, b) => (b.statusSince ?? "").localeCompare(a.statusSince ?? ""),
      name: (a, b) => a.name.localeCompare(b.name, "ar"),
      fileNo: (a, b) =>
        a.fileNo.localeCompare(b.fileNo, undefined, { numeric: true }),
    };
    return list.sort(by[sort]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, tab, query, status, branch, doctor, sort, caseType]);

  const setTag = async (p: Patient, t: string | undefined) => {
    setTagFor(null);
    try {
      const full = await repo.getPatient(p.id);
      onPatientChanged(await repo.updatePatient({ ...full, caseType: t }));
    } catch (e) {
      toast(errorText(e instanceof RepoError ? e.code : ""), "error");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">{tr("المرضى")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Switch on={hide} onChange={onHide} label={tr("إخفاء التفاصيل")} />
          {repo.kind === "local" && queue && (
            <button
              className="im-btn"
              style={{ borderRadius: 999 }}
              aria-label={tr("بيانات تجريبية")}
              onClick={() =>
                void createSampleData(repo, queue, (st: string) => toast(tr("بيانات تجريبية: {0}…", st)))
                  .then(onImported)
                  .catch(() => toast(tr("تعذّر إنشاء البيانات التجريبية."), "error"))
              }
            >
              <FlaskConical className="h-4 w-4" />
              <span className="hidden sm:inline">{tr("بيانات تجريبية")}</span>
            </button>
          )}
          <button
            className="im-btn"
            style={{ borderRadius: 999 }}
            onClick={() => setImporting(true)}
            aria-label={tr("استيراد")}
          >
            <FileUp className="h-4 w-4" />
            <span className="hidden sm:inline">{tr("استيراد")}</span>
          </button>
          <button className="im-btn im-btn-primary" onClick={onNew}>
            <Plus className="h-4 w-4" />
            {tr("مريض جديد")}
          </button>
        </div>
      </div>
      <nav
        className="mt-4 flex border-b"
        style={{ borderColor: "var(--im-line)" }}
        role="tablist"
      >
        {(
          [
            ["treatment", tr("علاج")],
            ["consult", tr("استشارات")],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className="im-utab"
            onClick={() => (setTab(id), setStatus(""))}
          >
            {name}{" "}
            <span className="im-chip ms-1 !px-1.5 !py-0 text-[11px]">
              {counts[id]}
            </span>
          </button>
        ))}
      </nav>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <label className="relative col-span-2 min-w-[12rem] flex-1">
              <span className="sr-only">{tr("بحث")}</span>
              <Search className="im-muted pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              <input
                className="im-input !rounded-full !ps-10"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("ابحث بالاسم أو رقم الملف أو نوع الحالة")}
              />
            </label>
            {tab === "treatment" && (
              <span className="relative" ref={statusRef}>
                <button
                  className="im-btn w-full sm:w-auto"
                  style={{ borderRadius: 999 }}
                  onClick={() => setMenu(menu === "status" ? null : "status")}
                  aria-haspopup="menu"
                >
                  <Filter className="h-4 w-4" />
                  {status ? STATUS_NAMES[status] : tr("الحالة")}
                </button>
                {menu === "status" && (
                  <span
                    role="menu"
                    className="im-card absolute end-0 top-12 z-20 flex w-44 flex-col p-1 shadow-xl"
                  >
                    {(["", "active", "finished"] as const).map((s) => (
                      <button
                        key={s || "all"}
                        role="menuitem"
                        className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]"
                        onClick={() => (setStatus(s), setMenu(null))}
                      >
                        {s ? STATUS_NAMES[s] : tr("الكل")}
                      </button>
                    ))}
                  </span>
                )}
              </span>
            )}
            <select
              className="im-input !rounded-full text-sm sm:!w-auto"
              value={branch}
              onChange={(e) => setBranch(e.target.value as Branch | "")}
              aria-label={tr("الفرع")}
            >
              <option value="">{tr("كل الفروع")}</option>
              {(Object.keys(BRANCH_NAMES) as Branch[]).map((b) => (
                <option key={b} value={b}>
                  {BRANCH_NAMES[b]}
                </option>
              ))}
            </select>
            {doctors.length > 1 && (
              <select
                className="im-input !rounded-full text-sm sm:!w-auto sm:max-w-[12rem]"
                value={doctor}
                onChange={(e) => setDoctor(e.target.value)}
                aria-label={tr("الطبيب")}
              >
                <option value="">{tr("كل الأطباء")}</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {doctorLabel(d)}
                  </option>
                ))}
              </select>
            )}
            {/* Phones: the case types as one more filter (the side panel is for wide screens). */}
            <select
              className="im-input !rounded-full text-sm lg:hidden"
              value={caseType}
              onChange={(e) => (e.target.value === "__add" ? setAddingType(true) : setCaseType(e.target.value))}
              aria-label={tr("تصفية حسب نوع الحالة")}
            >
              <option value="">{tab === "treatment" ? tr("كل المرضى") : tr("كل الاستشارات")}</option>
              {caseTypes.map((t) => (
                <option key={t} value={t}>
                  {tr(t)} ({base.filter((p) => p.caseType === t).length})
                </option>
              ))}
              <option value="__add">+ {tr("إضافة نوع حالة")}</option>
            </select>
            <span className="relative" ref={sortRef}>
              <button
                className="im-btn w-full sm:w-auto"
                style={{ borderRadius: 999 }}
                onClick={() => setMenu(menu === "sort" ? null : "sort")}
                aria-haspopup="menu"
              >
                <ArrowUpDown className="h-4 w-4" />
                {SORTS[sort]}
              </button>
              {menu === "sort" && (
                <span
                  role="menu"
                  className="im-card absolute end-0 top-12 z-20 flex w-44 flex-col p-1 shadow-xl"
                >
                  {(Object.keys(SORTS) as Sort[]).map((s) => (
                    <button
                      key={s}
                      role="menuitem"
                      className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]"
                      onClick={() => (setSort(s), setMenu(null))}
                    >
                      {SORTS[s]}
                    </button>
                  ))}
                </span>
              )}
            </span>
          </div>

          {loading ? (
            <p className="im-card im-muted p-8 text-center text-sm">
              {tr("جارٍ التحميل…")}
            </p>
          ) : shown.length === 0 ? (
            <div className="im-card flex flex-col items-center gap-2 px-6 py-10 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/dentera-mark.svg"
                alt=""
                aria-hidden="true"
                className="h-12 w-auto opacity-80"
              />
              <p className="font-bold">
                {base.length
                  ? tr("لا نتائج لهذا البحث")
                  : tab === "treatment"
                    ? tr("لا يوجد مرضى في العلاج")
                    : tr("لا توجد استشارات")}
              </p>
              <p className="im-muted text-sm">
                {base.length
                  ? tr("غيّر البحث أو التصفية.")
                  : tab === "treatment"
                    ? tr("كل المرضى حتى الآن في مرحلة الاستشارة، وينتقلون إلى هنا مع أول زيارة سجلات (قبل العلاج).")
                    : tr("أضف مريضاً جديداً أو استورد قائمة من النظام.")}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {shown.map((p) => (
                <li
                  key={p.id}
                  className="im-card flex items-center gap-3 px-3 py-2.5 hover:shadow-sm"
                >
                  <button
                    className="flex min-w-0 flex-1 items-center gap-3 text-start"
                    onClick={() => onOpen(p.id)}
                  >
                    <span className="im-avatar">
                      {hide ? "••" : initials(p.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate font-bold ${hide ? "im-blur" : ""}`}
                      >
                        {p.name}
                      </span>
                      <span className="im-muted mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`im-chip !py-0 font-mono ${hide ? "im-blur" : ""}`}
                          dir="ltr"
                        >
                          {p.fileNo}
                        </span>
                        {p.gender && (
                          <span>{p.gender === "m" ? tr("ذكر") : tr("أنثى")}</span>
                        )}
                        <span>{patientDoctor(p)}</span>
                      </span>
                    </span>
                    <span className="hidden w-40 flex-shrink-0 sm:block">
                      <span className="flex items-center gap-1.5 text-sm font-bold">
                        <span className={`im-dot im-dot-${p.status}`} />
                        {STATUS_NAMES[p.status]}
                      </span>
                      <span className="im-muted ms-3.5 block text-xs" dir="ltr">
                        {showDate(p.statusSince)}
                      </span>
                    </span>
                  </button>
                  <span className="relative hidden flex-shrink-0 md:block" ref={tagFor === p.id ? tagRef : undefined}>
                    <button
                      className="im-chip hover:bg-[var(--im-line)]"
                      onClick={() => setTagFor(tagFor === p.id ? null : p.id)}
                      aria-haspopup="menu"
                    >
                      {p.caseType ? (
                        <>
                          <Tag className="h-3 w-3" />
                          {tr(p.caseType)}
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          {tr("إضافة نوع")}
                        </>
                      )}
                    </button>
                    {tagFor === p.id && (
                      <span
                        role="menu"
                        className="im-card absolute end-0 top-8 z-20 flex w-56 flex-col p-1 shadow-xl"
                      >
                        {caseTypes.map((t) => (
                          <button
                            key={t}
                            role="menuitem"
                            className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]"
                            onClick={() => void setTag(p, t)}
                          >
                            {tr(t)}
                          </button>
                        ))}
                        {p.caseType && (
                          <button
                            role="menuitem"
                            className="rounded-lg px-3 py-2 text-start text-sm hover:bg-[var(--im-surface-2)]"
                            style={{ color: "var(--im-bad)" }}
                            onClick={() => void setTag(p, undefined)}
                          >
                            {tr("إزالة النوع")}
                          </button>
                        )}
                      </span>
                    )}
                  </span>
                  <button
                    className="im-icon-btn"
                    onClick={() => onOpen(p.id)}
                    aria-label={tr("فتح {0}", p.name)}
                  >
                    <ChevronLeft className="h-5 w-5 ltr:-scale-x-100" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="im-card hidden h-fit p-3 lg:block">
          <p className="mb-2 text-center text-sm font-bold">
            {tr("تصفية حسب نوع الحالة")}
          </p>
          {[
            {
              t: "",
              name: tab === "treatment" ? tr("كل المرضى") : tr("كل الاستشارات"),
            },
            ...caseTypes.map((t) => ({ t, name: tr(t) })),
          ].map(({ t, name }) => (
            <button
              key={t || "all"}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-start text-sm ${caseType === t ? "bg-[var(--im-surface-2)] font-bold" : "im-ink2 hover:bg-[var(--im-surface-2)]"}`}
              onClick={() => setCaseType(t)}
            >
              <span className="truncate">{name}</span>
              <span className="im-chip !px-1.5 !py-0 text-[11px]">
                {t ? base.filter((p) => p.caseType === t).length : base.length}
              </span>
            </button>
          ))}
          <button
            className="im-btn im-btn-sm mt-2 w-full"
            style={{ borderRadius: 999 }}
            onClick={() => setAddingType(true)}
          >
            <Plus className="h-4 w-4" />
            {tr("إضافة نوع حالة")}
          </button>
        </aside>
      </div>

      {addingType && (
        <CaseTypeForm
          onClose={() => setAddingType(false)}
          onSave={async (name) => {
            try {
              onCaseTypes(await repo.saveCaseTypes([...caseTypes, name]));
              setAddingType(false);
            } catch (e) {
              toast(errorText(e instanceof RepoError ? e.code : ""), "error");
            }
          }}
        />
      )}
      {importing && (
        <ImportPatients
          repo={repo}
          existing={patients}
          onClose={() => setImporting(false)}
          onDone={onImported}
        />
      )}
    </div>
  );
}

function CaseTypeForm({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  return (
    <Modal
      title={tr("إضافة نوع حالة")}
      onClose={onClose}
      footer={
        <>
          <button className="im-btn" onClick={onClose}>
            {tr("إلغاء")}
          </button>
          <button
            className="im-btn im-btn-primary"
            disabled={!name.trim()}
            onClick={() => void onSave(name)}
          >
            {tr("إضافة")}
          </button>
        </>
      }
    >
      <label className="im-label">
        {tr("اسم النوع")}
        <input
          className="im-input mt-1"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={tr("مثل: الصنف الثاني — هيكلي")}
        />
      </label>
    </Modal>
  );
}

const norm = (s: string) => s.toLowerCase().replace(/[\s_.\-/()]+/g, "");
const COLS = {
  fileNo: ["fileno", "patientfileno", "mrn", "رقمالملف", "الملف"],
  name: ["name", "patientname", "الاسم", "اسمالمريض"],
  doctor: ["doctor", "doctorname", "firstdoctor", "الطبيب"],
  branch: ["branch", "branchname", "الفرع"],
  gender: ["gender", "sex", "الجنس"],
};

/** Import a patient list (Excel or CSV, e.g. a PMS export): new file numbers become consultations. */
function ImportPatients({
  repo,
  existing,
  onClose,
  onDone,
}: {
  repo: Repo;
  existing: Patient[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<Patient[] | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{
    done: number;
    failed: number;
  } | null>(null);
  const read = async (file: File) => {
    setError("");
    try {
      const table = readSpreadsheet(
        new Uint8Array(await file.arrayBuffer()),
        file.name,
      );
      const at = table.findIndex(
        (r) =>
          r.some((c) => COLS.fileNo.includes(norm(c))) &&
          r.some((c) => COLS.name.includes(norm(c))),
      );
      if (at < 0)
        return setError(tr("لم أجد عمودي «رقم الملف» و«الاسم» في الملف."));
      const head = table[at].map(norm);
      const col = (k: keyof typeof COLS) =>
        head.findIndex((h) => COLS[k].includes(h));
      const c = {
        fileNo: col("fileNo"),
        name: col("name"),
        doctor: col("doctor"),
        branch: col("branch"),
        gender: col("gender"),
      };
      const known = new Set(existing.map((p) => p.fileNo));
      const today = new Date(Date.now() + 3 * 3600_000)
        .toISOString()
        .slice(0, 10);
      const list: Patient[] = [];
      for (const r of table.slice(at + 1)) {
        const fileNo = String(r[c.fileNo] ?? "").trim();
        const name = String(r[c.name] ?? "").trim();
        if (!fileNo || !name || known.has(fileNo)) continue;
        known.add(fileNo);
        const b = String(r[c.branch] ?? "");
        const g = String(r[c.gender] ?? "");
        list.push({
          id: crypto.randomUUID(),
          fileNo,
          name,
          doctor: String(r[c.doctor] ?? "").trim() || "—",
          branch: /khamis|خميس/i.test(b) ? "khamis" : "abha",
          gender: /^(m|male|ذكر)/i.test(g)
            ? "m"
            : /^(f|female|أنثى|انثى)/i.test(g)
              ? "f"
              : undefined,
          status: "registration",
          statusSince: today,
          createdAt: "",
          updatedAt: "",
        });
      }
      setRows(list);
    } catch {
      setError(tr("تعذّرت قراءة الملف. استخدم Excel ‎(.xlsx)‎ أو CSV."));
    }
  };
  const run = async () => {
    if (!rows) return;
    let done = 0;
    let failed = 0;
    setProgress({ done, failed });
    for (const p of rows) {
      try {
        await repo.createPatient(p);
        done++;
      } catch {
        failed++;
      }
      setProgress({ done, failed });
    }
    onDone();
  };
  return (
    <Modal
      title={tr("استيراد المرضى")}
      onClose={onClose}
      footer={
        <>
          <button className="im-btn" onClick={onClose}>
            {progress && progress.done + progress.failed === rows?.length
              ? tr("إغلاق")
              : tr("إلغاء")}
          </button>
          {rows && !progress && (
            <button
              className="im-btn im-btn-primary"
              disabled={!rows.length}
              onClick={() => void run()}
            >
              {tr("استيراد {0} مريض", rows.length)}
            </button>
          )}
        </>
      }
    >
      <p className="im-ink2 text-sm leading-7">
        {tr("ملف Excel أو CSV (مثل تقرير المرضى من النظام) فيه على الأقل عمودا «رقم")}
        {tr("الملف» و«الاسم»، واختيارياً «الطبيب» و«الفرع» و«الجنس». أرقام الملفات")}
        {tr("الموجودة تُتجاوز، والجدد يدخلون كاستشارات.")}
      </p>
      <input
        type="file"
        accept=".xlsx,.csv"
        className="im-input mt-3"
        onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])}
      />
      {error && (
        <p
          className="mt-2 text-sm font-semibold"
          style={{ color: "var(--im-bad)" }}
        >
          {error}
        </p>
      )}
      {rows && !progress && (
        <p className="mt-2 text-sm">
          {rows.length
            ? tr("{0} مريض جديد جاهز للاستيراد.", rows.length)
            : tr("لا يوجد مرضى جدد في الملف.")}
        </p>
      )}
      {progress && (
        <p className="mt-2 text-sm font-semibold">
          {tr("تم {0} من {1}", progress.done, rows?.length)}
          {progress.failed ? tr(" · تعذّر {0}", progress.failed) : ""}
        </p>
      )}
    </Modal>
  );
}
