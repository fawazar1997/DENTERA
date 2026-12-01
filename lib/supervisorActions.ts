"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDoctor, updateDoctor } from "./db";
import { supervisorMayEditDays } from "./supervisorAccess";
import { logActivity } from "./activity";
import { isLocale, defaultLocale, localePath } from "./i18n";
import { isBookingExtension } from "./extensions";

/**
 * The supervisor saves one doctor's working days (through the supervisor link), for the
 * coordination directory only: the website's working hours and the doctor's branches stay as the
 * control panel set them. Recorded in the activity log as the supervisor.
 */
export async function saveDoctorDaysSupervisorAction(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const locale = isLocale(String(formData.get("locale"))) ? (String(formData.get("locale")) as "ar" | "en") : defaultLocale;
  if (!(await supervisorMayEditDays(key))) throw new Error("Unauthorized");
  const id = String(formData.get("doctorId") ?? "");
  const doctor = await getDoctor(id);
  if (!doctor) throw new Error("Not found");
  const back = (query: string) => redirect(localePath(locale, `/doctor-days/${key}?doctor=${encodeURIComponent(id)}&${query}`));
  // Coordination mobile: digits only (Arabic digits read as Latin), empty removes it.
  const coordRaw = String(formData.get("coordinationNumber") ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\-()]/g, "");
  if (coordRaw && !/^\+?\d{7,15}$/.test(coordRaw)) back("error=coord");
  // Booking extension per branch of the doctor (from the fixed list); empty: none.
  const extensions: Record<string, string> = {};
  for (const branchId of doctor.branchIds ?? []) {
    const ext = String(formData.get(`extension_${branchId}`) ?? "");
    if (isBookingExtension(ext)) extensions[branchId] = ext;
  }
  const days: Record<string, number[]> = {};
  for (const branchId of doctor.branchIds ?? []) {
    const list = [...new Set(formData.getAll(`days_${branchId}`).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (list.length) days[branchId] = list;
  }
  // The leave: none when cleared or without a start date; the end may stay empty (until further notice).
  const iso = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : "";
  };
  const from = iso("leaveFrom");
  const to = iso("leaveTo");
  if (from && to && to < from) back("error=leave");
  const note = String(formData.get("leaveNote") ?? "").trim().slice(0, 80);
  const leave = formData.get("leaveClear") === "on" || !from ? undefined : { from, ...(to ? { to } : {}), ...(note ? { note } : {}) };
  await updateDoctor(id, {
    coordinationNumber: coordRaw || undefined,
    extensions: Object.keys(extensions).length ? extensions : undefined,
    directoryDays: Object.keys(days).length ? days : undefined,
    directoryLeave: leave,
  });
  await logActivity("supervisor", "/doctors", "update", `${doctor.nameAr} — ${locale === "ar" ? "التنسيق والتحويلة وأيام العمل والإجازة" : "coordination, extension, working days and leave"}`);
  revalidatePath("/", "layout");
  redirect(localePath(locale, `/doctor-days/${key}?doctor=${encodeURIComponent(id)}&saved=1`));
}
