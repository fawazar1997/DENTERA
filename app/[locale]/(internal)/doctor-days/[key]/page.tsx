import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Lock, Phone, Plane } from "lucide-react";
import { BOOKING_EXTENSIONS } from "@/lib/extensions";
import { isLocale, defaultLocale, type Locale, localePath } from "@/lib/i18n";
import { getBranches, getDoctors } from "@/lib/db";
import { getDictionary } from "@/lib/dictionaries";
import { supervisorText } from "@/lib/supervisorText";
import { supervisorMayEditDays } from "@/lib/supervisorAccess";
import { saveDoctorDaysSupervisorAction } from "@/lib/supervisorActions";
import { DAY_NAMES, WEEK_ORDER } from "@/lib/hours";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { DoctorHoursPicker } from "@/components/DoctorHoursPicker";
import { Logo } from "@/components/Logo";
import { riyadhDate } from "@/lib/financeMetrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dentera — الأطباء",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/**
 * Doctors' working days for the coordination directory, through the supervisor link (when Control
 * Panel → Supervisor link allows it): pick a doctor, tick their days in each of their branches.
 * Separate from the website's working hours; branches and every other detail stay the control
 * panel's. A wrong key, or the permission turned off, gets a plain 404.
 */
export default async function SupervisorDoctorDaysPage({
  params,
  searchParams,
}: {
  params: { locale: string; key: string };
  searchParams: Record<string, string | undefined>;
}) {
  const locale: Locale = isLocale(params.locale) ? params.locale : defaultLocale;
  if (!(await supervisorMayEditDays(params.key))) notFound();
  const ar = locale === "ar";
  const dict = getDictionary(locale);
  const t = supervisorText(locale);
  const [doctors, branches] = await Promise.all([getDoctors(), getBranches()]);
  const branchName = new Map(branches.map((b) => [b.id, ar ? b.nameAr : b.nameEn]));
  const base = localePath(locale, `/doctor-days/${params.key}`);
  const other = ar ? "en" : "ar";
  const Back = ar ? ArrowRight : ArrowLeft;

  const today = riyadhDate();
  const list = [...doctors]
    .sort((a, b) => (ar ? a.nameAr : a.nameEn).localeCompare(ar ? b.nameAr : b.nameEn, ar ? "ar" : "en"))
    .map((d) => ({
      id: d.id,
      name: ar ? d.nameAr : d.nameEn,
      other: ar ? d.nameEn : d.nameAr,
      branches: (d.branchIds ?? []).map((id) => branchName.get(id)).filter(Boolean).join("، ") || "—",
      ownHours: Object.values(d.directoryDays ?? {}).some((days) => days.length > 0),
      onLeave: Boolean(d.directoryLeave && (!d.directoryLeave.to || d.directoryLeave.to >= today)),
      href: `${base}?doctor=${encodeURIComponent(d.id)}`,
      current: d.id === searchParams.doctor,
    }));
  const doctor = doctors.find((d) => d.id === searchParams.doctor);
  const doctorBranches = doctor ? branches.filter((b) => doctor.branchIds?.includes(b.id)) : [];

  return (
    <div className="min-h-screen">
      <header className="bg-ink-950">
        <div className="container-x py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo className="h-8 w-auto flex-shrink-0 sm:h-9" />
              <span className="truncate text-base font-bold text-white sm:text-lg">{t.hoursTitle}</span>
            </div>
            <Link
              href={localePath(other, `/doctor-days/${params.key}${doctor ? `?doctor=${encodeURIComponent(doctor.id)}` : ""}`)}
              className="flex-shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-ink-100 hover:border-primary-400 hover:text-white"
            >
              {other === "ar" ? "العربية" : "English"}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sand-200">
              <Lock className="h-3.5 w-3.5 flex-shrink-0" />
              {t.internal}
            </span>
            <Link href={localePath(locale, `/supervisor/${params.key}`)} className="inline-flex items-center gap-1 text-xs font-semibold text-sand-200 hover:text-white">
              <Back className="h-3.5 w-3.5" />
              {t.home}
            </Link>
          </div>
        </div>
      </header>

      <main className="container-x py-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          {/* On a phone the list shows until a doctor is chosen. */}
          <section className={`card min-w-0 p-4 ${doctor ? "hidden lg:block" : ""}`}>
            <h1 className="mb-3 font-extrabold text-ink-950">{t.hoursPick}</h1>
            <DoctorHoursPicker doctors={list} labels={{ search: t.hoursSearch, none: t.hoursNone, ownHours: t.hoursOwn, leave: t.leaveBadge }} />
          </section>

          <section className="min-w-0">
            {!doctor ? (
              <div className="card hidden p-10 text-center text-ink-500 lg:block">
                <CalendarDays className="mx-auto h-10 w-10 text-primary-300" />
                <p className="mt-3">{t.hoursPick}</p>
              </div>
            ) : (
              <div className="card p-5 sm:p-6">
                <Link href={base} scroll={false} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline lg:hidden">
                  <Back className="h-4 w-4" />
                  {t.hoursBack}
                </Link>
                <h2 className="text-xl font-extrabold text-ink-950">{ar ? doctor.nameAr : doctor.nameEn}</h2>
                <p className="text-sm text-primary-700">{ar ? doctor.titleAr : doctor.titleEn}</p>
                {searchParams.saved === "1" && (
                  <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                    {t.hoursSavedNote}
                  </p>
                )}
                {/* Always the form: the coordination number needs no branch; days and extensions do. */}
                {(
                  <form
                    // A new key after each save: the fields show what was saved (e.g. a number typed in Arabic digits).
                    key={JSON.stringify([doctor.id, doctor.coordinationNumber, doctor.extensions, doctor.directoryDays, doctor.directoryLeave])}
                    action={saveDoctorDaysSupervisorAction}
                    className="mt-4 space-y-4"
                  >
                    <input type="hidden" name="key" value={params.key} />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="doctorId" value={doctor.id} />
                    {(searchParams.error === "leave" || searchParams.error === "coord") && (
                      <p role="alert" className="flex items-center gap-2 rounded-xl bg-accent-100 px-3 py-2 text-sm font-semibold text-ink-900">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        {searchParams.error === "coord" ? t.coordError : t.leaveError}
                      </p>
                    )}
                    {/* Coordination mobile and booking extension (the same fields as the control panel's doctor form). */}
                    <fieldset className="min-w-0 rounded-xl border border-primary-200 bg-primary-50/30 p-3">
                      <legend className="flex items-center gap-2 px-1 text-sm font-bold text-ink-900">
                        <Phone className="h-4 w-4 text-primary-600" />
                        {t.contactTitle}
                      </legend>
                      <label className="block text-sm font-semibold text-ink-700">
                        {t.coordLabel}
                        <input name="coordinationNumber" dir="ltr" inputMode="tel" defaultValue={doctor.coordinationNumber ?? ""} placeholder="05xxxxxxxx" className="input mt-1" />
                        <span className="mt-1 block text-xs font-normal text-ink-500">{t.coordHint}</span>
                      </label>
                      {doctorBranches.length > 0 && (
                        <div className="mt-3">
                          <p className="text-sm font-semibold text-ink-700">{t.extLabel}</p>
                          <p className="text-xs text-ink-500">{t.extHint}</p>
                          <div className="mt-2 grid gap-3 sm:grid-cols-2">
                            {doctorBranches.map((branch) => (
                              <label key={branch.id} className="block text-xs font-semibold text-ink-600">
                                {ar ? branch.nameAr : branch.nameEn}
                                <select name={`extension_${branch.id}`} defaultValue={doctor.extensions?.[branch.id] ?? ""} dir="ltr" className="input mt-1">
                                  <option value="">—</option>
                                  {BOOKING_EXTENSIONS.map((ext) => (
                                    <option key={ext} value={ext}>
                                      {ext}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </fieldset>
                    <p className="text-sm font-bold text-ink-900">{t.daysTitle}</p>
                    <p className="-mt-3 text-xs text-ink-500">{t.hoursBranchesNote}</p>
                    {doctorBranches.length === 0 && <p className="rounded-xl bg-sand-50 p-3 text-sm text-ink-600 ring-1 ring-ink-100">{t.hoursNoBranches}</p>}
                    {doctorBranches.map((branch) => {
                      const chosen = new Set(doctor.directoryDays?.[branch.id] ?? []);
                      return (
                        <fieldset key={branch.id} className="min-w-0 rounded-xl border border-ink-100 p-3">
                          <legend className="flex items-center gap-2 px-1 text-sm font-bold text-ink-900">
                            <CalendarDays className="h-4 w-4 text-primary-600" />
                            {ar ? branch.nameAr : branch.nameEn}
                          </legend>
                          <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {WEEK_ORDER.map((day) => (
                              <label
                                key={day}
                                className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-3 py-2.5 text-sm font-semibold text-ink-800 ring-1 ring-ink-100 has-[:checked]:bg-primary-50 has-[:checked]:text-primary-900 has-[:checked]:ring-primary-300"
                              >
                                <input type="checkbox" name={`days_${branch.id}`} value={day} defaultChecked={chosen.has(day)} className="h-4 w-4 rounded border-ink-300" />
                                {DAY_NAMES[locale][day]}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      );
                    })}
                    {/* Leave: shown on the doctor's card in the directory while it lasts. */}
                    <fieldset className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                      <legend className="flex items-center gap-2 px-1 text-sm font-bold text-ink-900">
                        <Plane className="h-4 w-4 text-amber-700" />
                        {t.leaveTitle}
                      </legend>
                      <p className="text-xs text-ink-500">{t.leaveHint}</p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <label className="text-sm font-semibold text-ink-700">
                          {t.leaveFrom}
                          <input type="date" name="leaveFrom" defaultValue={doctor.directoryLeave?.from ?? ""} className="input mt-1" />
                        </label>
                        <label className="text-sm font-semibold text-ink-700">
                          {t.leaveTo}
                          <input type="date" name="leaveTo" defaultValue={doctor.directoryLeave?.to ?? ""} className="input mt-1" />
                          <span className="mt-1 block text-xs font-normal text-ink-500">{t.leaveToHint}</span>
                        </label>
                        <label className="text-sm font-semibold text-ink-700 sm:col-span-2">
                          {t.leaveNote}
                          <input name="leaveNote" maxLength={80} defaultValue={doctor.directoryLeave?.note ?? ""} placeholder={t.leaveNotePlaceholder} className="input mt-1" />
                        </label>
                      </div>
                      {doctor.directoryLeave && (
                        <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink-700">
                          <input type="checkbox" name="leaveClear" className="h-4 w-4 accent-primary-600" />
                          {t.leaveClear}
                        </label>
                      )}
                    </fieldset>
                    <SubmitButton label={t.hoursSave} savedLabel={t.hoursSaved} />
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
