import Link from "next/link";
import { AlertTriangle, CheckCircle2, FolderOpen, Link2, Users } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/adminSession";
import { driveHealth } from "@/lib/googleDrive";
import { readImagingSettings } from "@/lib/imaging/access";
import { renewImagingLinkAction, saveImagingFolderAction, saveImagingOptionsAction, updateImagingUserAction } from "@/lib/imaging/adminActions";
import { SITE_URL } from "@/lib/seo";
import { CopyField } from "@/components/admin/CopyField";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { IssueCode } from "@/components/imaging/admin/IssueCode";

export const dynamic = "force-dynamic";

/** Control Panel → «ملف التصوير»: the Drive folder, the secret link, and who may open it (each with a code). */
export default async function ImagingAdminPage({ params, searchParams }: { params: { locale: string }; searchParams: Record<string, string | undefined> }) {
  await requireAdminPage(params.locale, "/imaging");
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  const [s, health] = await Promise.all([readImagingSettings(true), driveHealth()]);
  const en = locale === "en";
  const L = (ar: string, english: string) => (en ? english : ar);
  // The copied link opens the system in the admin's language (the key and codes work for both).
  const link = s.key ? `${SITE_URL}${en ? "/en" : ""}/imaging/${s.key}` : "";
  const notes: Record<string, string> = {
    folder: L("تم ربط المجلد.", "Folder linked."),
    link: L("تم تجديد الرابط، والرابط القديم لم يعد يعمل.", "Link renewed; the old link no longer works."),
    user: L("تم الحفظ.", "Saved."),
    options: L("تم الحفظ.", "Saved."),
  };
  const doctors = s.users.filter((u) => u.role === "doctor").map((u) => ({ id: u.id, name: u.name }));
  const dmy = (iso?: string) => (iso ? `⁦${iso.slice(0, 10).split("-").reverse().join("-")}⁩` : "—");

  return (
    <div className="container-x py-10" dir={en ? "ltr" : "rtl"}>
      <h1 className="text-2xl font-extrabold text-ink-950">{L("ملف التصوير", "Imaging")}</h1>
      <p className="mt-1 max-w-3xl text-ink-500">
        {L(
          "نظام ملف حالات التقويم: صور كل زيارة والأشعة والتحليل السيفالومتري والمسح ثلاثي الأبعاد والتقارير. كل الملفات تُحفظ في مجلد Google Drive الذي تختاره هنا، ويدخل كل طبيب برابط سري ورمز دخول خاص به.",
          "The orthodontic case file: each visit's photos, x-rays, 3D scans and reports. All files are kept in the Google Drive folder you choose here, and each doctor signs in with the secret link and their own access code."
        )}
      </p>
      {health !== "ok" && (
        <p role="alert" className="mt-5 flex max-w-3xl items-start gap-2 rounded-lg bg-accent-100 px-4 py-2 text-sm font-bold text-ink-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          {L("Google Drive غير متصل الآن. يُربط من", "Google Drive isn't connected. Connect it from")}{" "}
          <Link className="underline" href={localePath(locale, "/admin/forms")}>
            {L("أرشيف النماذج", "Forms archive")}
          </Link>
          .
        </p>
      )}
      {searchParams.saved && notes[searchParams.saved] && (
        <p role="status" className="mt-5 flex max-w-3xl items-center gap-2 rounded-lg bg-primary-100 px-4 py-2 text-sm font-bold text-ink-900">
          <CheckCircle2 className="h-4 w-4" />
          {notes[searchParams.saved]}
        </p>
      )}
      {searchParams.error === "folder" && (
        <p role="alert" className="mt-5 max-w-3xl rounded-lg bg-accent-100 px-4 py-2 text-sm font-bold text-ink-900">
          {L(
            "تعذّر الوصول إلى المجلد. الصق رابط مجلد في Drive الحساب المربوط (أو مجلد مشارك معه بصلاحية التعديل).",
            "Couldn't reach the folder. Paste the link of a folder in the connected account's Drive (or one shared with it with edit access)."
          )}
        </p>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
            <FolderOpen className="h-5 w-5 text-primary-600" />
            {L("مجلد Google Drive", "Google Drive folder")}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {s.rootFolderId ? (
              <>
                {L("المجلد الحالي:", "Current folder:")} <b className="text-ink-900">{s.rootFolderName || "—"}</b>.{" "}
                {L("داخله يُنشأ مجلد «المرضى»، ولكل مريض مجلد باسم رقم ملفه واسمه.", "A «المرضى» (patients) folder is created inside it, with one folder per patient named by file number and name.")}
              </>
            ) : (
              L("أنشئ مجلداً في Drive دنتيرا المربوط (مثلاً «Dentera Imaging») والصق رابطه هنا.", "Create a folder in the connected Dentera Drive (e.g. “Dentera Imaging”) and paste its link here.")
            )}
          </p>
          <form action={saveImagingFolderAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="locale" value={locale} />
            <label className="min-w-0 flex-1 text-xs font-semibold text-ink-600">
              {L("رابط المجلد", "Folder link")}
              <input name="folder" required dir="ltr" className="input mt-1" placeholder="https://drive.google.com/drive/folders/…" />
            </label>
            <SubmitButton label={s.rootFolderId ? L("تغيير المجلد", "Change folder") : L("ربط المجلد", "Link folder")} savedLabel={L("تم", "Done")} />
          </form>
          {s.rootFolderId && <p className="mt-2 text-xs text-ink-500">{L("تغيير المجلد لا ينقل الملفات القديمة؛ النظام يعرض محتوى المجلد المربوط فقط.", "Changing the folder doesn't move old files; the system shows only the linked folder's contents.")}</p>}
        </section>

        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
            <Link2 className="h-5 w-5 text-primary-600" />
            {L("الرابط السري", "Secret link")}
          </h2>
          {link ? (
            <>
              <p className="mt-1 text-sm text-ink-500">{L("لا يظهر في أي مكان بالموقع ولا في محركات البحث. أي رابط آخر يعطي «الصفحة غير موجودة». الدخول بالرابط + رمز الشخص.", "It isn't shown anywhere on the site or in search engines. Any other link gives “page not found”. Sign-in is the link plus the person's code.")}</p>
              <div className="mt-3">
                <CopyField value={link} copyLabel={L("نسخ", "Copy")} copiedLabel={L("تم النسخ", "Copied")} />
              </div>
              <form action={renewImagingLinkAction} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <ConfirmSubmit label={L("تجديد الرابط", "Renew link")} confirmText={L("سيتوقف الرابط الحالي وكل جلسات الدخول المفتوحة. متابعة؟", "The current link and every open session will stop working. Continue?")} />
              </form>
            </>
          ) : (
            <p className="mt-1 text-sm text-ink-500">{L("يُنشأ الرابط عند ربط المجلد أو إضافة أول شخص.", "The link is created when the folder is linked or the first person is added.")}</p>
          )}
          <form action={saveImagingOptionsAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink-100 pt-3">
            <input type="hidden" name="locale" value={locale} />
            <label className="flex items-center gap-2 text-sm text-ink-800">
              <input type="checkbox" name="keepOriginalScans" defaultChecked={Boolean(s.keepOriginalScans)} />
              {L("حفظ الأصل: الإبقاء على ملفات المسح الأصلية بجانب المضغوطة", "Keep originals: keep the original scan files next to the compressed ones")}
            </label>
            <SubmitButton label={L("حفظ", "Save")} savedLabel={L("تم", "Done")} />
          </form>
        </section>
      </div>

      <section className="card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
          <Users className="h-5 w-5 text-primary-600" />
          {L("الأطباء والمساعدون", "Doctors and assistants")}
        </h2>
        <p className="mt-1 text-sm text-ink-500">{L("لكل شخص رمز دخول خاص. الرمز يظهر مرة واحدة عند إنشائه؛ إذا نُسي أنشئ له رمزاً جديداً (القديم يتوقف فوراً).", "Each person has their own access code. It's shown once when created; if it's forgotten, issue a new one (the old one stops at once).")}</p>
        <ul className="mt-2 space-y-0.5 text-sm text-ink-600">
          <li>
            <b>{L("طبيب", "Doctor")}</b>: {L("يرى مرضاه فقط، والمريض الجديد يُسجَّل باسمه.", "sees only their own patients; new patients are filed under them.")}
          </li>
          <li>
            <b>{L("مساعد", "Assistant")}</b>: {L("يرى مرضى الأطباء المحددين له فقط.", "sees only the patients of the doctors ticked for them.")}
          </li>
          <li>
            <b>{L("مدير", "Manager")}</b>: {L("يرى كل المرضى ويختار أي طبيب.", "sees every patient and can pick any doctor.")}
          </li>
        </ul>
        <div className="mt-4">
          <IssueCode locale={locale} doctors={doctors} />
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                {[L("الاسم / بالإنجليزية", "Name / in English"), L("الدور", "Role"), L("مفعّل", "Active"), L("آخر دخول", "Last sign-in"), "", ""].map((h, i) => (
                  <th key={i} className="px-2 py-2 text-start first:rounded-s-lg last:rounded-e-lg">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {s.users.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-6 text-center text-ink-500">
                    {L("لا يوجد أحد بعد. أضف أول طبيب من الأعلى.", "No one yet. Add the first doctor above.")}
                  </td>
                </tr>
              )}
              {s.users.map((u) => (
                <tr key={u.id} className="align-top odd:bg-sand-50/60">
                  <td colSpan={3} className="px-2 py-2">
                    <form id={`u-${u.id}`} action={updateImagingUserAction} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_4rem] items-center gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={u.id} />
                      <input name="name" defaultValue={u.name} className="input py-1.5 text-sm" aria-label={L("الاسم", "Name")} />
                      <input name="nameEn" defaultValue={u.nameEn ?? ""} dir="ltr" placeholder={L("الاسم بالإنجليزية", "Name in English")} className="input py-1.5 text-sm" aria-label={L("الاسم بالإنجليزية", "Name in English")} />
                      <select name="role" defaultValue={u.role} className="input py-1.5 text-sm" aria-label={L("الدور", "Role")}>
                        <option value="doctor">{L("طبيب", "Doctor")}</option>
                        <option value="assistant">{L("مساعد", "Assistant")}</option>
                        <option value="manager">{L("مدير", "Manager")}</option>
                      </select>
                      <input type="checkbox" name="active" defaultChecked={u.active} aria-label={L("مفعّل", "Active")} className="justify-self-center" />
                      {u.role === "assistant" && (
                        <fieldset className="col-span-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-700">
                          <legend className="sr-only">{L("أطباء المساعد", "The assistant's doctors")}</legend>
                          <span className="font-semibold text-ink-500">{L("يعمل مع:", "Works with:")}</span>
                          {doctors.length === 0 && <span className="text-ink-500">{L("أضف طبيباً أولاً.", "Add a doctor first.")}</span>}
                          {doctors.map((d) => (
                            <label key={d.id} className="flex items-center gap-1">
                              <input type="checkbox" name="doctorIds" value={d.id} defaultChecked={u.doctorIds?.includes(d.id)} />
                              {d.name}
                            </label>
                          ))}
                          {!u.doctorIds?.length && doctors.length > 0 && <span className="font-bold text-accent-800">{L("لا يرى أي مريض حتى تختار أطباءه.", "Sees no patients until doctors are ticked.")}</span>}
                        </fieldset>
                      )}
                    </form>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-ink-500">{dmy(u.lastLoginAt)}</td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <div className="flex gap-1.5">
                      <button form={`u-${u.id}`} className="btn-outline py-1.5 text-xs">
                        {L("حفظ", "Save")}
                      </button>
                      <form action={updateImagingUserAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="delete" value="1" />
                        <ConfirmSubmit label={L("حذف", "Delete")} className="btn-outline py-1.5 text-xs" confirmText={L(`حذف ${u.name}؟ لن يستطيع الدخول.`, `Delete ${u.name}? They won't be able to sign in.`)} />
                      </form>
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <IssueCode locale={locale} id={u.id} compact doctors={doctors} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
