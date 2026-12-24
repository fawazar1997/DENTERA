"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionUser, verifySessionToken, type AdminUser } from "./auth";
import { logActivity } from "./activity";
import { canUseSection } from "./adminRoles";
import {
  createBranch,
  createOffer,
  createDepartment,
  createDoctor,
  createPartner,
  deleteBranch,
  deleteOffer,
  deleteDepartment,
  deleteDoctor,
  deletePartner,
  reorderPartners,
  getBranches,
  getDepartments,
  getDoctor,
  getOffer,
  getPartners,
  saveContentOverrides,
  setPageBanner,
  updateSettings,
  updateBranch,
  updateOffer,
  updateDepartment,
  updateDoctor,
  updatePartner,
} from "./db";
import { FINANCE_DATA_TAG } from "./privateBlob";
import { deleteImage, uploadImage } from "./blob";
import { scheduleFromForm } from "./hours";
import { isBookingExtension } from "./extensions";
import { parsePriceWorkbook, savePriceList, type PriceList } from "./prices";
import { CONTENT_SECTIONS, defaultText } from "./content";
import { googleMapsSearchUrl } from "./defaults";
import {
  HOME_SECTIONS,
  LOGO_GROUPS,
  homeSectionOrder,
  PAGE_KEYS,
  type LogoGroup,
  type PageKey,
  type WeekSchedule,
} from "./types";
import { SOCIAL_PLATFORMS, type SocialLinks } from "./social";
import { deleteBookingsUpTo } from "./bookings";
import { defaultLocale, isLocale, localePath } from "./i18n";

/**
 * Server actions can be invoked from any page, not just /admin (which the
 * middleware guards), so each action checks the admin session itself.
 */
async function requireAdmin(): Promise<AdminUser> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) {
    throw new Error("Unauthorized");
  }
  return "admin";
}

/**
 * For the actions of a section other accounts may also use (marketing:
 * medical team, website content, clinic information): the admin, or an
 * account allowed that section.
 */
async function requireSection(...sections: string[]): Promise<AdminUser> {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !sections.some((section) => canUseSection(user, section))) {
    throw new Error("Unauthorized");
  }
  return user;
}

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function optStr(formData: FormData, key: string): string | undefined {
  const value = str(formData, key);
  return value || undefined;
}

function optNum(formData: FormData, key: string): number | undefined {
  const raw = str(formData, key);
  if (!raw) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** An http(s) link, or undefined — never a javascript: or other scheme. */
function optUrl(formData: FormData, key: string): string | undefined {
  const value = str(formData, key);
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function fileOrNull(formData: FormData, key: string): File | null {
  const value = formData.get(key);
  return value instanceof File ? value : null;
}

function revalidateAll() {
  // Every page reads from the same store, so refresh them all.
  revalidatePath("/", "layout");
}

/** After a doctor's change: the dashboards match doctors by name, so their kept figures are refreshed too. */
function revalidateDoctors() {
  revalidateTag(FINANCE_DATA_TAG);
  revalidateAll();
}

/** The doctor's own hours, for the branches ticked both to work at and to set hours for. */
function doctorHours(formData: FormData) {
  const branchIds = new Set(formData.getAll("branchIds").map(String));
  const hours: Record<string, WeekSchedule> = {};
  for (const id of formData.getAll("hoursFor").map(String)) {
    if (branchIds.has(id)) hours[id] = scheduleFromForm(formData, `hours_${id}_`);
  }
  return Object.keys(hours).length > 0 ? hours : undefined;
}

/** Other departments ticked besides the main one (none: undefined). */
function extraDepartments(formData: FormData): string[] | undefined {
  const main = str(formData, "departmentId");
  const ids = [...new Set(formData.getAll("extraDepartmentIds").map(String))].filter(
    (id) => id && id !== main
  );
  return ids.length > 0 ? ids : undefined;
}

/** Booking extension per branch ("extension_<branchId>" fields). */
function doctorExtensions(formData: FormData): Record<string, string> | undefined {
  const extensions: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (!name.startsWith("extension_")) continue;
    const ext = String(value).trim();
    if (isBookingExtension(ext)) extensions[name.slice("extension_".length)] = ext;
  }
  return Object.keys(extensions).length > 0 ? extensions : undefined;
}

function doctorFields(formData: FormData) {
  return {
    nameEn: str(formData, "nameEn"),
    nameAr: str(formData, "nameAr"),
    titleEn: str(formData, "titleEn"),
    titleAr: str(formData, "titleAr"),
    departmentId: str(formData, "departmentId"),
    extraDepartmentIds: extraDepartments(formData),
    bioEn: optStr(formData, "bioEn"),
    bioAr: optStr(formData, "bioAr"),
    yearsExperience: optNum(formData, "yearsExperience"),
    qualificationsEn: optStr(formData, "qualificationsEn"),
    qualificationsAr: optStr(formData, "qualificationsAr"),
    experienceEn: optStr(formData, "experienceEn"),
    experienceAr: optStr(formData, "experienceAr"),
    servicesEn: optStr(formData, "servicesEn"),
    servicesAr: optStr(formData, "servicesAr"),
    achievementsEn: optStr(formData, "achievementsEn"),
    achievementsAr: optStr(formData, "achievementsAr"),
    languagesEn: optStr(formData, "languagesEn"),
    languagesAr: optStr(formData, "languagesAr"),
    branchIds: formData.getAll("branchIds").map(String),
    hours: doctorHours(formData),
    pmsNames: optStr(formData, "pmsNames"),
    coordinationNumber: optStr(formData, "coordinationNumber"),
    extensions: doctorExtensions(formData),
    showInDirectory: formData.get("showInDirectory") === "on",
    showCoordinationOnSite: formData.get("showCoordinationOnSite") === "on",
    showHoursInDirectory: formData.get("showHoursInDirectory") === "on",
    active: formData.get("active") === "on",
  };
}

export async function createDoctorAction(formData: FormData) {
  const user = await requireSection("/doctors");
  const photoUrl = await uploadImage(fileOrNull(formData, "photo"), "doctors");
  await createDoctor({ ...doctorFields(formData), photoUrl });
  await logActivity(user, "/doctors", "create", str(formData, "nameAr"));
  revalidateDoctors();
}

export async function updateDoctorAction(formData: FormData) {
  const user = await requireSection("/doctors");
  const id = str(formData, "id");
  const oldPhotoUrl = (await getDoctor(id))?.photoUrl;
  const newPhotoUrl = await uploadImage(fileOrNull(formData, "photo"), "doctors");
  const removePhoto = formData.get("removePhoto") === "on";
  // A new upload replaces the photo; "remove" clears it; otherwise keep it.
  const photoUrl = newPhotoUrl ?? (removePhoto ? undefined : oldPhotoUrl);
  await updateDoctor(id, { ...doctorFields(formData), photoUrl });
  if (oldPhotoUrl && oldPhotoUrl !== photoUrl) await deleteImage(oldPhotoUrl);
  await logActivity(user, "/doctors", "update", str(formData, "nameAr"));
  revalidateDoctors();
}

export async function deleteDoctorAction(formData: FormData) {
  const user = await requireSection("/doctors");
  const name = (await getDoctor(str(formData, "id")))?.nameAr;
  const id = str(formData, "id");
  const photoUrl = (await getDoctor(id))?.photoUrl;
  if (await deleteDoctor(id)) await deleteImage(photoUrl);
  await logActivity(user, "/doctors", "delete", name);
  revalidateDoctors();
}

export async function createDepartmentAction(formData: FormData) {
  const user = await requireSection("/departments");
  await createDepartment({
    nameEn: str(formData, "nameEn"),
    nameAr: str(formData, "nameAr"),
    descriptionEn: str(formData, "descriptionEn"),
    descriptionAr: str(formData, "descriptionAr"),
    icon: str(formData, "icon") || "auto",
    active: formData.get("active") === "on",
  });
  await logActivity(user, "/departments", "create", str(formData, "nameAr"));
  revalidateAll();
}

export async function updateDepartmentAction(formData: FormData) {
  const user = await requireSection("/departments");
  const id = str(formData, "id");
  await updateDepartment(id, {
    nameEn: str(formData, "nameEn"),
    nameAr: str(formData, "nameAr"),
    descriptionEn: str(formData, "descriptionEn"),
    descriptionAr: str(formData, "descriptionAr"),
    icon: str(formData, "icon") || "auto",
    active: formData.get("active") === "on",
  });
  await logActivity(user, "/departments", "update", str(formData, "nameAr"));
  revalidateAll();
}

export async function deleteDepartmentAction(formData: FormData) {
  const user = await requireSection("/departments");
  const name = (await getDepartments()).find((d) => d.id === str(formData, "id"))?.nameAr;
  await deleteDepartment(str(formData, "id"));
  await logActivity(user, "/departments", "delete", name);
  revalidateAll();
}

function pageKey(formData: FormData): PageKey | null {
  const page = str(formData, "page");
  return (PAGE_KEYS as readonly string[]).includes(page)
    ? (page as PageKey)
    : null;
}

/** Which version of a banner a form changes: the wide one or the phone one. */
function bannerVariant(formData: FormData): "desktop" | "mobile" {
  return formData.get("variant") === "mobile" ? "mobile" : "desktop";
}

export async function updateBannerAction(formData: FormData) {
  const user = await requireSection("/banners");
  const page = pageKey(formData);
  if (!page) return;
  const url = await uploadImage(fileOrNull(formData, "banner"), "banners");
  if (url) await setPageBanner(page, url, bannerVariant(formData));
  await logActivity(user, "/banners", "upload", `${str(formData, "page")} (${bannerVariant(formData)})`);
  revalidateAll();
}

export async function removeBannerAction(formData: FormData) {
  const user = await requireSection("/banners");
  const page = pageKey(formData);
  if (!page) return;
  await setPageBanner(page, undefined, bannerVariant(formData));
  await logActivity(user, "/banners", "delete", `${str(formData, "page")} (${bannerVariant(formData)})`);
  revalidateAll();
}

export async function setHomeBannerVisibilityAction(formData: FormData) {
  const user = await requireSection("/banners");
  await updateSettings({ showHomeBanner: formData.get("visible") === "on" });
  await logActivity(user, "/banners", "settings", "home");
  revalidateAll();
}

/** Whether the branch photo stays in the home headline's slideshow. */
export async function setHeroShowImageAction(formData: FormData) {
  const user = await requireSection("/banners");
  await updateSettings({ heroShowImage: formData.get("visible") === "on" });
  await logActivity(user, "/banners", "settings", "hero");
  revalidateAll();
}

export async function updateHeroImageAction(formData: FormData) {
  const user = await requireSection("/banners");
  const url = await uploadImage(fileOrNull(formData, "image"), "hero");
  if (url) await updateSettings({ heroImageUrl: url });
  await logActivity(user, "/banners", "upload", "hero");
  revalidateAll();
}

export async function removeHeroImageAction() {
  const user = await requireSection("/banners");
  await updateSettings({ heroImageUrl: undefined });
  await logActivity(user, "/banners", "delete", "hero");
  revalidateAll();
}

// Social media

export async function saveSocialAction(formData: FormData) {
  const user = await requireSection("/social");
  const social: SocialLinks = {};
  for (const platform of SOCIAL_PLATFORMS) {
    const url = optUrl(formData, platform.key);
    if (url) social[platform.key] = url;
  }
  await updateSettings({ social });
  await logActivity(user, "/social", "update", undefined);
  revalidateAll();
}

// Partners

function partnerFields(formData: FormData) {
  const group = str(formData, "group");
  return {
    group: (LOGO_GROUPS as readonly string[]).includes(group)
      ? (group as LogoGroup)
      : undefined,
    nameEn: str(formData, "nameEn"),
    nameAr: str(formData, "nameAr"),
    websiteUrl: optUrl(formData, "websiteUrl"),
    active: formData.get("active") === "on",
  };
}

export async function createPartnerAction(formData: FormData) {
  const user = await requireSection("/partners");
  const logoUrl = await uploadImage(fileOrNull(formData, "logo"), "partners");
  await createPartner({ ...partnerFields(formData), logoUrl });
  await logActivity(user, "/partners", "create", str(formData, "nameAr") || str(formData, "nameEn"));
  revalidateAll();
}

export async function updatePartnerAction(formData: FormData) {
  const user = await requireSection("/partners");
  const id = str(formData, "id");
  const newLogoUrl = await uploadImage(fileOrNull(formData, "logo"), "partners");
  const logoUrl =
    newLogoUrl ?? (await getPartners()).find((p) => p.id === id)?.logoUrl;
  await updatePartner(id, { ...partnerFields(formData), logoUrl });
  await logActivity(user, "/partners", "update", str(formData, "nameAr") || str(formData, "nameEn"));
  revalidateAll();
}

export async function reorderPartnersAction(formData: FormData) {
  const user = await requireSection("/partners");
  const group = str(formData, "group");
  if (!(LOGO_GROUPS as readonly string[]).includes(group)) return;
  await reorderPartners(group as LogoGroup, formData.getAll("order").map(String));
  await logActivity(user, "/partners", "move", str(formData, "group"));
  revalidateAll();
}

export async function deletePartnerAction(formData: FormData) {
  const user = await requireSection("/partners");
  const partner = (await getPartners()).find((p) => p.id === str(formData, "id"));
  const name = partner?.nameAr || partner?.nameEn;
  await deletePartner(str(formData, "id"));
  await logActivity(user, "/partners", "delete", name);
  revalidateAll();
}

// Branches

function branchFields(formData: FormData) {
  const nameAr = str(formData, "nameAr");
  const addressAr = str(formData, "addressAr");
  return {
    nameEn: str(formData, "nameEn"),
    nameAr,
    addressEn: str(formData, "addressEn"),
    addressAr,
    mapUrl:
      optUrl(formData, "mapUrl") ??
      googleMapsSearchUrl(`عيادات دنتيرا ${nameAr} ${addressAr}`),
    phone: optStr(formData, "phone"),
    schedule: scheduleFromForm(formData),
    hoursNoteEn: optStr(formData, "hoursNoteEn"),
    hoursNoteAr: optStr(formData, "hoursNoteAr"),
    // The old free-text hours are replaced by the schedule once saved.
    hoursEn: undefined,
    hoursAr: undefined,
    active: formData.get("active") === "on",
  };
}

export async function createBranchAction(formData: FormData) {
  const user = await requireSection("/branches");
  await createBranch(branchFields(formData));
  await logActivity(user, "/branches", "create", str(formData, "nameAr"));
  revalidateAll();
}

export async function updateBranchAction(formData: FormData) {
  const user = await requireSection("/branches");
  await updateBranch(str(formData, "id"), branchFields(formData));
  await logActivity(user, "/branches", "update", str(formData, "nameAr"));
  revalidateAll();
}

export async function deleteBranchAction(formData: FormData) {
  const user = await requireSection("/branches");
  const name = (await getBranches()).find((b) => b.id === str(formData, "id"))?.nameAr;
  await deleteBranch(str(formData, "id"));
  await logActivity(user, "/branches", "delete", name);
  revalidateAll();
}

// Site texts & numbers

/**
 * Saves one section of the Texts & Numbers editor. Fields are named
 * "en:section.key" / "ar:section.key"; only known fields are accepted.
 */
export async function saveContentAction(formData: FormData) {
  const user = await requireSection("/texts");
  const sectionId = str(formData, "section");
  const section = CONTENT_SECTIONS.find((s) => s.id === sectionId);
  if (!section) return;

  const values = section.fields.flatMap((field) =>
    (["en", "ar"] as const).map((locale) => {
      const key = `${section.id}.${field.key}`;
      return {
        locale,
        key,
        value: String(formData.get(`${locale}:${key}`) ?? ""),
        fallback: defaultText(locale, key),
      };
    })
  );
  await saveContentOverrides(values);
  await logActivity(user, "/texts", "update", section.label.ar);
  revalidateAll();
}

// Offers

/** A YYYY-MM-DD date from a date input, or undefined. */
function optDate(formData: FormData, key: string): string | undefined {
  const value = str(formData, key);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function offerFields(formData: FormData) {
  return {
    titleEn: str(formData, "titleEn"),
    titleAr: str(formData, "titleAr"),
    summaryEn: optStr(formData, "summaryEn"),
    summaryAr: optStr(formData, "summaryAr"),
    detailsEn: optStr(formData, "detailsEn"),
    detailsAr: optStr(formData, "detailsAr"),
    termsEn: optStr(formData, "termsEn"),
    termsAr: optStr(formData, "termsAr"),
    priceNow: optNum(formData, "priceNow"),
    priceWas: optNum(formData, "priceWas"),
    endsAt: optDate(formData, "endsAt"),
    departmentId: optStr(formData, "departmentId"),
    branchIds: formData.getAll("branchIds").map(String),
    order: optNum(formData, "order"),
    active: formData.get("active") === "on",
    // Only a form that has the option can turn it off (a form opened before
    // the option existed leaves the offer on the home page).
    showOnHome: formData.has("showOnHomeField") ? formData.get("showOnHome") === "on" : undefined,
  };
}

export async function createOfferAction(formData: FormData) {
  const user = await requireSection("/offers");
  const imageUrl = await uploadImage(fileOrNull(formData, "image"), "offers");
  await createOffer({ ...offerFields(formData), imageUrl });
  await logActivity(user, "/offers", "create", str(formData, "titleAr"));
  revalidateAll();
}

export async function updateOfferAction(formData: FormData) {
  const user = await requireSection("/offers");
  const id = str(formData, "id");
  const current = await getOffer(id);
  const newImageUrl = await uploadImage(fileOrNull(formData, "image"), "offers");
  // A new image (portrait 4:5) replaces both of an older offer's images.
  const imageUrl = newImageUrl ?? current?.imageUrl;
  const mobileImageUrl = newImageUrl ? undefined : current?.mobileImageUrl;
  await updateOffer(id, { ...offerFields(formData), imageUrl, mobileImageUrl });
  await logActivity(user, "/offers", "update", str(formData, "titleAr"));
  revalidateAll();
}

export async function deleteOfferAction(formData: FormData) {
  const user = await requireSection("/offers");
  const name = (await getOffer(str(formData, "id")))?.titleAr;
  await deleteOffer(str(formData, "id"));
  await logActivity(user, "/offers", "delete", name);
  revalidateAll();
}

// Staff coordination directory

/** 24 random bytes → 32 URL-safe characters; not guessable. */
function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Creates (or replaces, revoking the old one) the private directory link. */
export async function generateDirectoryKeyAction() {
  const user = await requireAdmin();
  await updateSettings({ directoryKey: randomKey() });
  await logActivity(user, "/directory", "link", undefined);
  revalidateAll();
}

/** Lets the supervisor link edit doctors' working hours, or not. */
export async function setSupervisorHoursPermissionAction(formData: FormData) {
  const user = await requireAdmin();
  await updateSettings({ supervisorCanEditHours: formData.get("allowed") === "on" });
  await logActivity(user, "/supervisor", "settings", "hours");
  revalidateAll();
}

/** Shows or hides doctors' working hours in the coordination directory (all doctors). */
export async function setDirectoryHoursVisibilityAction(formData: FormData) {
  const user = await requireAdmin();
  await updateSettings({ directoryShowHours: formData.get("visible") === "on" });
  await logActivity(user, "/directory", "settings", "hours");
  revalidateAll();
}

/** Creates (or replaces, revoking the old one) the staff price list link. */
export async function generatePricesKeyAction() {
  const user = await requireAdmin();
  await updateSettings({ pricesKey: randomKey() });
  await logActivity(user, "/prices", "link", undefined);
  revalidateAll();
}

/** Replaces the price list with the one in an uploaded Excel file. */
export async function uploadPricesAction(formData: FormData) {
  const user = await requireAdmin();
  const locale = str(formData, "locale");
  const back = (query: string) =>
    redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/prices?${query}`));
  const file = fileOrNull(formData, "file");
  if (!file || file.size === 0 || file.size > 5 * 1024 * 1024) back("error=file");
  let list: PriceList;
  try {
    list = parsePriceWorkbook(new Uint8Array(await file!.arrayBuffer()));
  } catch {
    return back("error=format");
  }
  await savePriceList(list);
  await logActivity(user, "/prices", "upload", `${list.sections.reduce((n, s) => n + s.items.length, 0)}`);
  back(`imported=${list.sections.reduce((n, s) => n + s.items.length, 0)}`);
}

/** Creates (or replaces, revoking the old one) the call center's bookings link. */
export async function generateBookingsKeyAction() {
  const user = await requireAdmin();
  await updateSettings({ bookingsKey: randomKey() });
  await logActivity(user, "/bookings", "link", undefined);
  revalidateAll();
}

/** Creates (or replaces, revoking the old one) the supervisor's bookings link. */
export async function generateBookingsSupervisorKeyAction() {
  const user = await requireAdmin();
  await updateSettings({ bookingsSupervisorKey: randomKey() });
  await logActivity(user, "/supervisor", "link", undefined);
  revalidateAll();
}

/** Permanently deletes booking requests received on or before a date. */
export async function deleteOldBookingsAction(formData: FormData) {
  const user = await requireAdmin();
  const locale = str(formData, "locale");
  const count = await deleteBookingsUpTo(str(formData, "upTo"));
  await logActivity(user, "/bookings", "delete", `${str(formData, "upTo")} (${count})`);
  revalidateAll();
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/bookings?deleted=${count}`));
}

// Home page sections

/** Saves the home page section order and which sections are shown. */
export async function updateHomeSectionsAction(formData: FormData) {
  const user = await requireSection("/home");
  const shown = new Set(formData.getAll("shown").map(String));
  await updateSettings({
    hiddenHomeSections: HOME_SECTIONS.filter((section) => !shown.has(section)),
    homeSectionOrder: homeSectionOrder(formData.getAll("order").map(String)),
  });
  await logActivity(user, "/home", "update", undefined);
  revalidateAll();
}
