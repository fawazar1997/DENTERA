import { COORDINATORS_PAUSED } from "@/lib/features";
import Link from "next/link";
import { headers } from "next/headers";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Link2, Plus, UserPlus } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/adminSession";
import { getDoctors } from "@/lib/db";
import { riyadhDate } from "@/lib/financeMetrics";
import { loadCoordinatorsView } from "@/lib/financeCache";
import { giveKeys, overlaps, readCoordinators, saveCoordinators, spanInMonth, type Assignment } from "@/lib/coordinators";
import { coordinatorLinkAction, deleteAssignmentAction, importDistributionAction, saveAssignmentAction, saveCoordinatorAction } from "@/lib/coordinatorActions";
import { CoordinatorsView, coordState } from "@/components/coordinators/CoordinatorsView";
import { ActiveTabIntoView } from "@/components/finance/ActiveTabIntoView";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { CopyField } from "@/components/admin/CopyField";

export const dynamic = "force-dynamic";

type Search = Record<string, string | undefined>;

/** The last 12 months, newest last. */
function recentMonths(): string[] {
  const out: string[] = [];
  let [y, m] = riyadhDate().slice(0, 7).split("-").map(Number);
  for (let i = 0; i < 12; i++) {
    out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m--;
    if (!m) {
      m = 12;
      y--;
    }
  }
  return out;
}

const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** Control Panel → المنسقات: the coordinators' monthly performance, and who follows which doctor when. */
export default async function CoordinatorsPage({ params, searchParams }: { params: { locale: string }; searchParams: Search }) {
  await requireAdminPage(params.locale, "/coordinators");
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const ar = locale === "ar";
  const base = localePath(locale, "/admin/coordinators");
  const tab = searchParams.tab === "assign" ? "assign" : "perf";
  const month = /^\d{4}-\d{2}$/.test(searchParams.month ?? "") ? searchParams.month! : prevMonth(riyadhDate().slice(0, 7));

  return (
    <div className="container-x py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-ink-950">{ar ? "المنسقات" : "Coordinators"}</h1>
          {COORDINATORS_PAUSED && (
            <p className="mt-2 inline-block rounded-lg bg-accent-100 px-3 py-1 text-sm font-bold text-ink-900">
              {ar ? "موقوف مؤقتاً: مخفي من القائمة ورابط المشرف، والروبوت لا يجلب بياناته. البيانات محفوظة." : "Paused for now: hidden from the menu and the supervisor link, and the robot doesn't fetch its data. The data is kept."}
            </p>
          )}
          <p className="mt-1 max-w-3xl text-ink-500">
            {ar
              ? "أداء أطباء كل منسقة حجوزات شهريًا: المواعيد والحضور، والمبيعات مقابل الهدف، وخطط العلاج، والمرضى الجدد — حسب توزيع الأطباء على المنسقات في كل فترة. تظهر اللوحة نفسها في رابط المشرف، وكل منسقة ترى أرقامها فقط في رابطها الخاص (تبويب التوزيع ← روابط المنسقات)."
              : "Each booking coordinator's doctors, month by month: appointments and attendance, sales against target, treatment plans and new patients — by who followed which doctor in each period. The same dashboard is in the supervisor link, and each coordinator sees only her own figures in her private link (Assignments → Coordinators' links)."}
          </p>
        </div>
        <nav className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card">
          {[
            { key: "perf", name: ar ? "الأداء" : "Performance" },
            { key: "assign", name: ar ? "التوزيع" : "Assignments" },
          ].map((k) => (
            <Link
              key={k.key}
              href={`${base}?tab=${k.key}`}
              aria-current={tab === k.key ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold ${tab === k.key ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-50"}`}
            >
              {k.name}
            </Link>
          ))}
        </nav>
      </div>
      <ActiveTabIntoView deps={tab} />
      <div className="mt-6">
        {tab === "perf" ? (
          <PerfTab locale={locale} searchParams={searchParams} base={base} />
        ) : (
          <AssignTab locale={locale} searchParams={searchParams} month={month} />
        )}
      </div>
    </div>
  );
}

async function PerfTab({ locale, searchParams, base }: { locale: Locale; searchParams: Search; base: string }) {
  const state = coordState(searchParams);
  const lang = locale === "en" ? "en" : "ar";
  return (
    <CoordinatorsView
      view={state.mode === "month" ? await loadCoordinatorsView(state.month, lang) : undefined}
      compare={state.mode === "compare" ? await Promise.all(state.range.map((m) => loadCoordinatorsView(m, lang))) : undefined}
      locale={locale}
      months={recentMonths()}
      base={base}
      fixed={{ tab: "perf" }}
      state={state}
    />
  );
}

async function AssignTab({ locale, searchParams, month }: { locale: Locale; searchParams: Search; month: string }) {
  const ar = locale === "ar";
  const [data, doctors] = await Promise.all([readCoordinators(), getDoctors()]);
  // Coordinators added before private links existed get theirs here, once.
  if (giveKeys(data)) await saveCoordinators(data);
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const linkOf = (key: string) => `${proto}://${host}${localePath(locale, `/coordinators/${key}`)}`;
  const docName = new Map(doctors.map((d) => [d.id, ar ? d.nameAr : d.nameEn]));
  const coordName = new Map(data.coordinators.map((c) => [c.id, c.name]));
  const clash = overlaps(data.assignments);
  const filter = searchParams.coord ?? "";
  const shown = data.assignments
    .filter((a) => !filter || a.coordinatorId === filter)
    .sort((a, b) => (coordName.get(a.coordinatorId) ?? "").localeCompare(coordName.get(b.coordinatorId) ?? "") || b.from.localeCompare(a.from));
  const branchName = (b: string) => (b === "both" ? (ar ? "الفرعين" : "Both") : b === "khamis" ? (ar ? "خميس مشيط" : "Khamis") : ar ? "أبها" : "Abha");
  const dmy = (d?: string) => (d ? `⁦${d.split("-").reverse().join("-")}⁩` : ar ? "مستمر" : "ongoing");
  const notes: Record<string, string> = ar
    ? { coordinator: "تم حفظ المنسقة.", assignment: "تم حفظ التوزيع.", deleted: "تم الحذف.", import: "تم استيراد التوزيع.", link: "تم إنشاء رابط جديد، والرابط السابق لم يعد يعمل." }
    : { coordinator: "Coordinator saved.", assignment: "Assignment saved.", deleted: "Deleted.", import: "Distribution imported.", link: "New link created; the old one no longer works." };
  const errors: Record<string, string> = ar
    ? { fields: "أكمل الحقول: المنسقة والطبيب وتاريخ البداية (والنهاية بعدها).", format: "تعذّرت قراءة الملف: الأعمدة المنسقة، الطبيب، الفرع، التارجت." }
    : { fields: "Fill in the coordinator, doctor and start date (and an end after it).", format: "The file couldn't be read: columns coordinator, doctor, branch, target." };
  const doctorOptions = [...doctors].sort((a, b) => (ar ? a.nameAr : a.nameEn).localeCompare(ar ? b.nameAr : b.nameEn, ar ? "ar" : "en"));

  const AssignmentForm = ({ a }: { a?: Assignment }) => (
    <form action={saveAssignmentAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <input type="hidden" name="locale" value={locale} />
      {a && <input type="hidden" name="id" value={a.id} />}
      <label className="text-xs font-semibold text-ink-600 lg:col-span-1">
        {ar ? "المنسقة" : "Coordinator"}
        <select name="coordinatorId" required defaultValue={a?.coordinatorId ?? filter} className="input mt-1">
          <option value="">—</option>
          {data.coordinators.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-ink-600 lg:col-span-2">
        {ar ? "الطبيب" : "Doctor"}
        <select name="doctorId" required defaultValue={a?.doctorId ?? ""} className="input mt-1">
          <option value="">—</option>
          {doctorOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {ar ? d.nameAr : d.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-ink-600">
        {ar ? "الفرع" : "Branch"}
        <select name="branch" defaultValue={a?.branch ?? "abha"} className="input mt-1">
          <option value="abha">{branchName("abha")}</option>
          <option value="khamis">{branchName("khamis")}</option>
          <option value="both">{branchName("both")}</option>
        </select>
      </label>
      <label className="text-xs font-semibold text-ink-600">
        {ar ? "الهدف الشهري ر.س" : "Monthly target (SAR)"}
        <input name="target" defaultValue={a?.target ?? ""} inputMode="decimal" dir="ltr" className="input mt-1" />
      </label>
      <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1 lg:grid-cols-1">
        <label className="text-xs font-semibold text-ink-600">
          {ar ? "من" : "From"}
          <input type="date" name="from" required defaultValue={a?.from ?? `${month}-01`} className="input mt-1" />
        </label>
        <label className="text-xs font-semibold text-ink-600">
          {ar ? "إلى (اختياري)" : "To (optional)"}
          <input type="date" name="to" defaultValue={a?.to ?? ""} className="input mt-1" />
        </label>
      </div>
      <div className="sm:col-span-2 lg:col-span-6">
        <SubmitButton label={ar ? "حفظ" : "Save"} savedLabel={ar ? "تم الحفظ" : "Saved"} />
      </div>
    </form>
  );

  return (
    <div className="space-y-5">
      {searchParams.saved && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          {notes[searchParams.saved] ?? ""}
          {searchParams.saved === "import" && ` (${searchParams.n ?? 0})`}
        </p>
      )}
      {searchParams.unmatched && (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
          {ar ? "أطباء لم يُعرف طبيبهم في لوحة التحكم (لم يُضافوا): " : "Doctors not found in the control panel (not added): "}
          {searchParams.unmatched}
        </p>
      )}
      {searchParams.error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-accent-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          {errors[searchParams.error] ?? errors.fields}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <UserPlus className="h-5 w-5 text-primary-600" />
            {ar ? "المنسقات" : "Coordinators"}
          </h2>
          <ul className="mt-3 space-y-2">
            {data.coordinators.map((c) => (
              <li key={c.id}>
                <form action={saveCoordinatorAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={c.id} />
                  <input name="name" defaultValue={c.name} className="input min-w-0 flex-1 py-1.5 text-sm" />
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                    <input type="checkbox" name="active" defaultChecked={c.active} className="h-4 w-4 accent-primary-600" />
                    {ar ? "فعّالة" : "Active"}
                  </label>
                  <button className="btn-outline py-1.5 text-sm">{ar ? "حفظ" : "Save"}</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={saveCoordinatorAction} className="mt-3 flex gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input name="name" required placeholder={ar ? "اسم منسقة جديدة" : "New coordinator's name"} className="input min-w-0 flex-1 py-1.5 text-sm" />
            <button className="btn-primary py-1.5 text-sm">
              <Plus className="h-4 w-4" />
              {ar ? "إضافة" : "Add"}
            </button>
          </form>
        </section>
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <FileSpreadsheet className="h-5 w-5 text-primary-600" />
            {ar ? "استيراد ملف التوزيع" : "Import a distribution file"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "ملف Excel بالأعمدة: المنسقة، الطبيب، الفرع (ابها / الخميس / الفرعين)، التارجت المستهدف. يبدأ التوزيع الجديد من التاريخ المختار، وينتهي التوزيع السابق لنفس الأطباء في اليوم الذي قبله."
              : "An Excel file with the columns: coordinator, doctor, branch (Abha / Khamis / both), target. The new distribution starts on the chosen date; the same doctors' earlier assignments end the day before."}
          </p>
          <form action={importDistributionAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="locale" value={locale} />
            <label className="text-xs font-semibold text-ink-600">
              {ar ? "يبدأ من" : "Starts on"}
              <input type="date" name="from" required defaultValue={`${month}-01`} className="input mt-1 !w-auto" />
            </label>
            <input type="file" name="file" required accept=".xlsx" className="input min-w-0 max-w-xs flex-1 text-xs" />
            <ConfirmSubmit label={ar ? "استيراد" : "Import"} confirmText={ar ? "استيراد التوزيع من هذا التاريخ؟" : "Import the distribution from this date?"} className="btn-primary" />
          </form>
        </section>
      </div>

      {data.coordinators.length > 0 && (
        <section className="card p-5" id="links">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <Link2 className="h-5 w-5 text-primary-600" />
            {ar ? "روابط المنسقات" : "Coordinators' links"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "لكل منسقة رابط خاص يفتح لوحة الأداء بأرقامها ونتائجها فقط (أطباؤها، المبيعات مقابل الهدف، المواعيد، خطط العلاج)، دون تسجيل دخول ودون أرقام غيرها. يُنشأ الرابط تلقائياً عند إضافة المنسقة، ويتوقف إذا أُلغي تفعيلها أو أُنشئ لها رابط جديد."
              : "Each coordinator has a private link to the performance dashboard with only her own figures (her doctors, sales against target, appointments, treatment plans), with no login and nobody else's numbers. It's created when she's added, and stops working if she's deactivated or given a new link."}
          </p>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {data.coordinators.map((c) => (
              <li key={c.id} className="min-w-0 rounded-xl p-3 ring-1 ring-ink-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-bold text-ink-900">{c.name}</span>
                  {!c.active && <span className="rounded-full bg-ink-50 px-2 py-0.5 text-[11px] font-bold text-ink-600">{ar ? "غير فعّالة — الرابط متوقف" : "Inactive — link off"}</span>}
                </div>
                {c.active && c.key && (
                  <div className="mt-2">
                    <CopyField value={linkOf(c.key)} copyLabel={ar ? "نسخ" : "Copy"} copiedLabel={ar ? "تم النسخ" : "Copied"} />
                  </div>
                )}
                <form action={coordinatorLinkAction} className="mt-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={c.id} />
                  <ConfirmSubmit
                    label={ar ? "إنشاء رابط جديد" : "New link"}
                    confirmText={ar ? `إنشاء رابط جديد لـ${c.name}؟ الرابط الحالي سيتوقف.` : `Create a new link for ${c.name}? The current one will stop working.`}
                    className="text-xs font-bold text-accent-800 underline"
                  />
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="card p-5" open={data.assignments.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 font-bold text-primary-800">
          <Plus className="h-4 w-4" />
          {ar ? "إضافة طبيب لمنسقة" : "Assign a doctor to a coordinator"}
        </summary>
        <div className="mt-4">
          <AssignmentForm />
        </div>
      </details>

      <section className="card min-w-0 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-ink-900">{ar ? "التوزيع" : "Assignments"}</h2>
          <nav className="flex flex-wrap gap-1 text-xs font-bold">
            {[{ id: "", name: ar ? "الكل" : "All" }, ...data.coordinators].map((c) => (
              <Link
                key={c.id || "all"}
                href={`?tab=assign${c.id ? `&coord=${c.id}` : ""}`}
                className={`rounded-full px-3 py-1.5 ${filter === c.id ? "bg-ink-900 text-white" : "bg-ink-50 text-ink-700 hover:bg-ink-100"}`}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        </div>
        {shown.length === 0 ? (
          <p className="mt-4 rounded-lg bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">{ar ? "لا يوجد توزيع بعد." : "No assignments yet."}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {shown.map((a) => {
              const now = spanInMonth(a, riyadhDate().slice(0, 7));
              return (
                <li key={a.id}>
                  <details className={`rounded-xl ring-1 ${clash.has(a.id) ? "ring-accent-300" : "ring-ink-100"}`}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 font-bold text-ink-900">{docName.get(a.doctorId) ?? a.doctorId}</span>
                      <span className="text-xs font-semibold text-primary-800">{coordName.get(a.coordinatorId)}</span>
                      <span className="text-xs text-ink-600">{branchName(a.branch)}</span>
                      <span className="text-xs tabular-nums text-ink-600">{a.target ? a.target.toLocaleString("en-US") : "—"}</span>
                      <span className="text-xs text-ink-500">
                        {dmy(a.from)} → {dmy(a.to)}
                      </span>
                      {now && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{ar ? "حالي" : "Current"}</span>}
                      {clash.has(a.id) && (
                        <span className="rounded-full bg-accent-100 px-2 py-0.5 text-[11px] font-bold text-ink-900">{ar ? "تداخل مع منسقة أخرى" : "Overlaps another coordinator"}</span>
                      )}
                    </summary>
                    <div className="border-t border-ink-100 px-3 py-3">
                      <AssignmentForm a={a} />
                      <form action={deleteAssignmentAction} className="mt-2">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={a.id} />
                        <ConfirmSubmit label={ar ? "حذف" : "Delete"} confirmText={ar ? "حذف هذا التوزيع؟" : "Delete this assignment?"} className="text-xs font-bold text-accent-800 underline" />
                      </form>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
