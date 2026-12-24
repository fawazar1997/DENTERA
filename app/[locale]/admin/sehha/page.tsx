import Link from "next/link";
import { headers } from "next/headers";
import { AlertTriangle, CheckCircle2, ExternalLink, FileSpreadsheet, Link2, ShieldCheck } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/adminSession";
import { getDoctors, getSettings } from "@/lib/db";
import { branchOfTab, readSehha, sehhaBranch, type SehhaTab } from "@/lib/sehha";
import { sehhaText } from "@/lib/sehhaText";
import { deleteImportedSehhaAction, generateSehhaKeyAction, importSehhaAction, setSehhaOldAction } from "@/lib/sehhaActions";
import { supervisorText } from "@/lib/supervisorText";
import { CopyField } from "@/components/admin/CopyField";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SehhaBoard } from "@/components/sehha/SehhaBoard";
import { BranchSwitch } from "@/components/sehha/BranchSwitch";

export const dynamic = "force-dynamic";

/** Control Panel → طلبات منصة صحة: every request, the staff link, and the Excel file. */
export default async function SehhaAdminPage({ params, searchParams }: { params: { locale: string }; searchParams: Record<string, string | undefined> }) {
  await requireAdminPage(params.locale, "/sehha");
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const ar = locale === "ar";
  const t = sehhaText(locale);
  const st = supervisorText(locale);
  const [{ requests }, doctors, settings] = await Promise.all([readSehha(), getDoctors().catch(() => []), getSettings()]);
  const names = doctors.filter((d) => d.active).map((d) => (ar ? d.nameAr : d.nameEn)).sort((a, b) => a.localeCompare(b, ar ? "ar" : "en"));
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const path = settings.sehhaKey ? localePath(locale, `/sehha/${settings.sehhaKey}`) : "";
  const old = searchParams.old === "1";
  // One branch's record at a time (after a CSV correction, the branch it corrected).
  const branch = sehhaBranch(searchParams.branch) ?? (searchParams.csv === "khamis" ? "khamis" : "abha");
  const ofBranch = requests.filter((r) => branchOfTab(r.tab) === branch);
  const boardHref = (b: string, showOld: boolean) => localePath(locale, `/admin/sehha?branch=${b}${showOld ? "&old=1" : ""}#record`);
  const imported = requests.filter((r) => r.importKey && r.status === "archived" && !r.history.length).length;
  const n = (v?: string) => Number(v ?? 0).toLocaleString("en-US");

  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-extrabold text-ink-950">{t.title}</h1>
      <p className="mt-1 max-w-3xl text-ink-500">{t.subtitle}</p>
      {searchParams.saved === "link" && (
        <p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <CheckCircle2 className="h-4 w-4" />
          {ar ? "تم إنشاء رابط جديد للموظفات، والرابط السابق لم يعد يعمل." : "A new staff link was created; the old one no longer works."}
        </p>
      )}

      {searchParams.imported !== undefined && (
        <p role="status" className="mt-4 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          {ar
            ? `أُضيف ${n(searchParams.imported)} سجل، وحُدِّث ${n(searchParams.updated)} سجل مستورد سابقًا. ${n(searchParams.guessed)} تاريخ إجازة لم يُكتب كاملًا في الملف فقُدِّر (علامة ≈)، و${n(searchParams.partial)} سجل فيه خانات لم تُقرأ فبقيت كما كُتبت.`
            : `Added ${n(searchParams.imported)} records and refreshed ${n(searchParams.updated)} imported before. ${n(searchParams.guessed)} leave dates weren't written in full and were estimated (≈); ${n(searchParams.partial)} records have cells that couldn't be read, kept as written.`}
        </p>
      )}
      {searchParams.csv !== undefined && (
        <p role="status" className="mt-4 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          {t.tabs[searchParams.csv as SehhaTab]}:{" "}
          {ar
            ? `صُحّح ${n(searchParams.fixed)} رقم هوية، وأُضيف ${n(searchParams.added)} سجل جديد، وبقي ${n(searchParams.left)} رقم هوية لم يُقرأ.`
            : `${n(searchParams.fixed)} ID numbers corrected, ${n(searchParams.added)} new records added, ${n(searchParams.left)} ID numbers still unread.`}
        </p>
      )}
      {searchParams.removed !== undefined && (
        <p role="status" className="mt-4 rounded-lg bg-primary-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          {ar ? `حُذف ${n(searchParams.removed)} سجلًا مستوردًا.` : `Removed ${n(searchParams.removed)} imported records.`}
        </p>
      )}
      {searchParams.error && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-lg bg-accent-100 px-4 py-2.5 text-sm font-bold text-ink-900">
          <AlertTriangle className="h-4 w-4" />
          {searchParams.error === "csv"
            ? ar
              ? "لم يُعرف دور ملف CSV هذا: ارفع ورقة دور أو فرع كاملة من الملف، ومعها صف العناوين."
              : "Couldn't tell which floor this CSV is: upload a whole floor or branch sheet with its header row."
            : ar ? "تعذّرت قراءة الملف: ارفع ملف Excel (.xlsx) فيه أوراق الأدوار وعمود «اسم المريض»." : "The file couldn't be read: upload an Excel file (.xlsx) with the floors' sheets and a «اسم المريض» column."}
        </p>
      )}

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <Link2 className="h-5 w-5 text-primary-600" />
            {ar ? "رابط الموظفات" : "Staff link"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "تختار منه الموظفة الفرع أولًا (أبها حسب الأدوار، أو الخميس)، ثم ترفع الطلبات الجديدة في سجل فرعها فقط، وتغيّر حالتها (طلبات آخر 30 يومًا). لا يحتاج تسجيل دخول، ويظهر أيضًا كبطاقة في صفحة «الأنظمة الإدارية» للموظفين."
              : "Staff choose the branch first (Abha by floor, or Khamis), then add new requests to that branch's own record and change their status (the last 30 days). No sign-in needed; it is also a card on the staff «Administrative systems» page."}
          </p>
          {path ? (
            <div className="mt-4 space-y-3">
              <CopyField value={`${proto}://${host}${path}`} copyLabel={ar ? "نسخ" : "Copy"} copiedLabel={ar ? "تم النسخ" : "Copied"} />
              <Link href={path} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary-700">
                <ExternalLink className="h-4 w-4" />
                {ar ? "فتح الرابط" : "Open the link"}
              </Link>
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-600">{t.noLink}</p>
          )}
          <form action={generateSehhaKeyAction} className="mt-4">
            <input type="hidden" name="locale" value={locale} />
            {path ? (
              <ConfirmSubmit
                label={ar ? "إنشاء رابط جديد" : "New link"}
                confirmText={ar ? "إنشاء رابط جديد؟ الرابط الحالي سيتوقف." : "Create a new link? The current one will stop working."}
                className="text-xs font-bold text-accent-800 underline"
              />
            ) : (
              <button className="btn-primary">{ar ? "إنشاء الرابط" : "Create the link"}</button>
            )}
          </form>
          <OldRecords link="staff" shown={settings.sehhaOldForStaff === true} locale={locale} />
        </section>
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <ShieldCheck className="h-5 w-5 text-primary-600" />
            {ar ? "رابط المشرف" : "Supervisor link"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "يرى المشرف كل الطلبات من صفحته (بطاقة «طلبات منصة صحة»)، ويغيّر حالتها ويصدّرها Excel. السجل السابق لا يظهر له إلا إذا أظهرته من هنا."
              : "The supervisor sees every request from their page (the “Sehha requests” card), changes statuses and exports to Excel. They see the old records only when you show them from here."}
          </p>
          <Link href={localePath(locale, "/admin/supervisor")} className="btn-outline mt-4">
            {st.openManage}
          </Link>
          <OldRecords link="supervisor" shown={settings.sehhaOldForSupervisor === true} locale={locale} />
        </section>
      </div>

      <section className="card mt-4 p-6">
        <h2 className="flex items-center gap-2 font-bold text-ink-900">
          <FileSpreadsheet className="h-5 w-5 text-primary-600" />
          {ar ? "استيراد الملف السابق" : "Import the old spreadsheet"}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-500">
          {ar
            ? "ارفع ملف «بيانات المراجعين لمنصة صحة» (Excel): تُقرأ كل أوراقه (الدور الثالث والرابع والخامس وفرع الخميس) وتُضاف بحالة «سجل سابق». التواريخ الهجرية والميلادية وأرقام Excel تُحوَّل تلقائيًا، والتواريخ الناقصة (مثل «23» فقط) تُقدَّر من ترتيب الصفوف وتظهر بعلامة ≈ مع ما كُتب، وما لا يُقرأ يبقى كما كُتب. استيراد الملف مرة ثانية لا يكرر السجلات، بل يحدّث ما لم يعدّله أحد. ولتصحيح أرقام الهويات التي أتلفها Excel ارفع كل ورقة بصيغة CSV: تُصحَّح الأرقام في السجلات نفسها، ولا يُضاف إلا الصفوف الجديدة."
            : "Upload the «بيانات المراجعين لمنصة صحة» Excel file: all its sheets (3rd, 4th, 5th floor, Khamis) are read and added as «Old record». Hijri, Gregorian and Excel dates are converted; incomplete dates (just «23») are estimated from the rows around them and shown with ≈ and what was written; what can't be read is kept as written. Importing the file again doesn't duplicate records: it refreshes the ones nobody changed. To correct the ID numbers Excel cut, upload each sheet as CSV: the numbers are fixed in the same records, and only new rows are added."}
        </p>
        <form action={importSehhaAction} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="file" name="file" required accept=".xlsx,.csv" className="input min-w-0 max-w-sm flex-1 text-xs" />
          <ConfirmSubmit label={ar ? "استيراد" : "Import"} confirmText={ar ? "استيراد سجلات الملف؟" : "Import the file's records?"} className="btn-primary" />
        </form>
        {imported > 0 && (
          <form action={deleteImportedSehhaAction} className="mt-3">
            <input type="hidden" name="locale" value={locale} />
            <ConfirmSubmit
              label={ar ? `حذف السجلات المستوردة (${n(String(imported))})` : `Remove the imported records (${n(String(imported))})`}
              confirmText={ar ? "حذف كل السجلات المستوردة التي لم تُعدَّل؟ (الطلبات الجديدة لا تتأثر)" : "Remove every imported record nobody changed? (New requests aren't affected.)"}
              className="text-xs font-bold text-accent-800 underline"
            />
          </form>
        )}
      </section>

      <div id="record" className="mt-8 scroll-mt-6">
        <div className="mb-4">
          <BranchSwitch branch={branch} href={{ abha: boardHref("abha", old), khamis: boardHref("khamis", old) }} t={t} />
        </div>
        <SehhaBoard
          key={branch}
          branch={branch}
          requests={old ? ofBranch : ofBranch.filter((r) => r.status !== "archived")}
          role="admin"
          doctors={names}
          exportHref={`/api/sehha/export?branch=${branch}`}
          archived={{ count: ofBranch.filter((r) => r.status === "archived").length, shown: old, href: boardHref(branch, !old) }}
          t={t}
        />
      </div>
    </div>
  );
}

/** Whether a private link shows the old spreadsheet's records, with the button that changes it. */
function OldRecords({ link, shown, locale }: { link: "supervisor" | "staff"; shown: boolean; locale: Locale }) {
  const ar = locale === "ar";
  return (
    <form action={setSehhaOldAction} aria-label={link} className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink-50 pt-4 text-sm">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="link" value={link} />
      <input type="hidden" name="show" value={shown ? "0" : "1"} />
      <span className="text-ink-600">
        {ar ? "السجل السابق في هذا الرابط:" : "Old records in this link:"} <b className="text-ink-900">{shown ? (ar ? "ظاهر" : "shown") : ar ? "مخفي" : "hidden"}</b>
      </span>
      <button className="btn-outline py-1.5 text-sm">{shown ? (ar ? "إخفاء" : "Hide") : ar ? "إظهار" : "Show"}</button>
      {link === "staff" && (
        <span className="basis-full text-xs text-ink-500">
          {ar
            ? "إظهاره يعني أن كل من معه الرابط يرى بيانات كل المرضى السابقين وأرقام هوياتهم دون تسجيل دخول. ما مضى عليه أكثر من 30 يومًا للاطلاع فقط."
            : "Showing them means anyone with the link sees every past patient's details and ID number without signing in. Anything older than 30 days is to view only."}
        </span>
      )}
    </form>
  );
}
