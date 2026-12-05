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
  const link = s.key ? `${SITE_URL}/imaging/${s.key}` : "";
  const notes: Record<string, string> = { folder: "تم ربط المجلد.", link: "تم تجديد الرابط، والرابط القديم لم يعد يعمل.", user: "تم الحفظ.", options: "تم الحفظ." };
  const dmy = (iso?: string) => (iso ? `⁦${iso.slice(0, 10).split("-").reverse().join("-")}⁩` : "—");

  return (
    <div className="container-x py-10" dir="rtl">
      <h1 className="text-2xl font-extrabold text-ink-950">ملف التصوير</h1>
      <p className="mt-1 max-w-3xl text-ink-500">
        نظام ملف حالات التقويم: صور كل زيارة والأشعة والتحليل السيفالومتري والمسح ثلاثي الأبعاد والتقارير. كل الملفات تُحفظ في مجلد Google Drive الذي تختاره هنا، ويدخل كل طبيب برابط سري ورمز دخول خاص به.
      </p>
      {health !== "ok" && (
        <p role="alert" className="mt-5 flex max-w-3xl items-start gap-2 rounded-lg bg-accent-100 px-4 py-2 text-sm font-bold text-ink-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          Google Drive غير متصل الآن. يُربط من{" "}
          <Link className="underline" href={localePath(locale, "/admin/forms")}>
            أرشيف النماذج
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
          تعذّر الوصول إلى المجلد. الصق رابط مجلد في Drive الحساب المربوط (أو مجلد مشارك معه بصلاحية التعديل).
        </p>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
            <FolderOpen className="h-5 w-5 text-primary-600" />
            مجلد Google Drive
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {s.rootFolderId ? (
              <>
                المجلد الحالي: <b className="text-ink-900">{s.rootFolderName || "—"}</b>. داخله يُنشأ مجلد «المرضى»، ولكل مريض مجلد باسم رقم ملفه واسمه.
              </>
            ) : (
              "أنشئ مجلداً في Drive دنتيرا المربوط (مثلاً «Dentera Imaging») والصق رابطه هنا."
            )}
          </p>
          <form action={saveImagingFolderAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="locale" value={locale} />
            <label className="min-w-0 flex-1 text-xs font-semibold text-ink-600">
              رابط المجلد
              <input name="folder" required dir="ltr" className="input mt-1" placeholder="https://drive.google.com/drive/folders/…" />
            </label>
            <SubmitButton label={s.rootFolderId ? "تغيير المجلد" : "ربط المجلد"} savedLabel="تم" />
          </form>
          {s.rootFolderId && <p className="mt-2 text-xs text-ink-500">تغيير المجلد لا ينقل الملفات القديمة؛ النظام يعرض محتوى المجلد المربوط فقط.</p>}
        </section>

        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
            <Link2 className="h-5 w-5 text-primary-600" />
            الرابط السري
          </h2>
          {link ? (
            <>
              <p className="mt-1 text-sm text-ink-500">لا يظهر في أي مكان بالموقع ولا في محركات البحث. أي رابط آخر يعطي «الصفحة غير موجودة». الدخول بالرابط + رمز الشخص.</p>
              <div className="mt-3">
                <CopyField value={link} copyLabel="نسخ" copiedLabel="تم النسخ" />
              </div>
              <form action={renewImagingLinkAction} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <ConfirmSubmit label="تجديد الرابط" confirmText="سيتوقف الرابط الحالي وكل جلسات الدخول المفتوحة. متابعة؟" />
              </form>
            </>
          ) : (
            <p className="mt-1 text-sm text-ink-500">يُنشأ الرابط عند ربط المجلد أو إضافة أول شخص.</p>
          )}
          <form action={saveImagingOptionsAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink-100 pt-3">
            <input type="hidden" name="locale" value={locale} />
            <label className="flex items-center gap-2 text-sm text-ink-800">
              <input type="checkbox" name="keepOriginalScans" defaultChecked={Boolean(s.keepOriginalScans)} />
              حفظ الأصل: الإبقاء على ملفات المسح الأصلية بجانب المضغوطة
            </label>
            <SubmitButton label="حفظ" savedLabel="تم" />
          </form>
        </section>
      </div>

      <section className="card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-extrabold text-ink-950">
          <Users className="h-5 w-5 text-primary-600" />
          الأطباء والمساعدون
        </h2>
        <p className="mt-1 text-sm text-ink-500">لكل شخص رمز دخول خاص. الرمز يظهر مرة واحدة عند إنشائه؛ إذا نُسي أنشئ له رمزاً جديداً (القديم يتوقف فوراً).</p>
        <div className="mt-4">
          <IssueCode locale={locale} />
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="bg-ink-950 text-xs text-white">
                {["الاسم", "الدور", "مفعّل", "آخر دخول", "", ""].map((h, i) => (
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
                    لا يوجد أحد بعد. أضف أول طبيب من الأعلى.
                  </td>
                </tr>
              )}
              {s.users.map((u) => (
                <tr key={u.id} className="align-top odd:bg-sand-50/60">
                  <td colSpan={3} className="px-2 py-2">
                    <form id={`u-${u.id}`} action={updateImagingUserAction} className="grid grid-cols-[minmax(0,1fr)_8rem_4rem] items-center gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={u.id} />
                      <input name="name" defaultValue={u.name} className="input py-1.5 text-sm" aria-label="الاسم" />
                      <select name="role" defaultValue={u.role} className="input py-1.5 text-sm" aria-label="الدور">
                        <option value="doctor">طبيب</option>
                        <option value="assistant">مساعد</option>
                      </select>
                      <input type="checkbox" name="active" defaultChecked={u.active} aria-label="مفعّل" className="justify-self-center" />
                    </form>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-ink-500">{dmy(u.lastLoginAt)}</td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <div className="flex gap-1.5">
                      <button form={`u-${u.id}`} className="btn-outline py-1.5 text-xs">
                        حفظ
                      </button>
                      <form action={updateImagingUserAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="delete" value="1" />
                        <ConfirmSubmit label="حذف" className="btn-outline py-1.5 text-xs" confirmText={`حذف ${u.name}؟ لن يستطيع الدخول.`} />
                      </form>
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <IssueCode locale={locale} id={u.id} compact />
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
