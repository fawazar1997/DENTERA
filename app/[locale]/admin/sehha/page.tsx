import Link from "next/link";
import { headers } from "next/headers";
import { CheckCircle2, ExternalLink, Link2, ShieldCheck } from "lucide-react";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/adminSession";
import { getDoctors, getSettings } from "@/lib/db";
import { readSehha } from "@/lib/sehha";
import { sehhaText } from "@/lib/sehhaText";
import { generateSehhaKeyAction } from "@/lib/sehhaActions";
import { supervisorText } from "@/lib/supervisorText";
import { CopyField } from "@/components/admin/CopyField";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SehhaBoard } from "@/components/sehha/SehhaBoard";

export const dynamic = "force-dynamic";

/** Control Panel → طلبات منصة صحة: every request, the staff link, and the Excel file. */
export default async function SehhaAdminPage({ params, searchParams }: { params: { locale: string }; searchParams: { saved?: string } }) {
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

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <Link2 className="h-5 w-5 text-primary-600" />
            {ar ? "رابط الموظفات" : "Staff link"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "ترفع منه الموظفات الطلبات الجديدة في تبويب الدور أو الفرع، ويتابعن حالتها (طلبات آخر 30 يومًا). لا يحتاج تسجيل دخول."
              : "Staff add new requests under their floor or branch and follow their status (the last 30 days). No sign-in needed."}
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
        </section>
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-bold text-ink-900">
            <ShieldCheck className="h-5 w-5 text-primary-600" />
            {ar ? "رابط المشرف" : "Supervisor link"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {ar
              ? "يرى المشرف كل الطلبات من صفحته (بطاقة «طلبات منصة صحة»)، ويغيّر حالتها ويصدّرها Excel."
              : "The supervisor sees every request from their page (the “Sehha requests” card), changes statuses and exports to Excel."}
          </p>
          <Link href={localePath(locale, "/admin/supervisor")} className="btn-outline mt-4">
            {st.openManage}
          </Link>
        </section>
      </div>

      <div className="mt-8">
        <SehhaBoard requests={requests} role="admin" doctors={names} exportHref="/api/sehha/export" t={t} />
      </div>
    </div>
  );
}
