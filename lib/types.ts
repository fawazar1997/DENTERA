import type { SocialLinks } from "./social";

export type Department = {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  /** A dental icon key, or "auto" to pick one from the department name. */
  icon: string;
  active: boolean;
};

export type Doctor = {
  id: string;
  nameEn: string;
  nameAr: string;
  titleEn: string;
  titleAr: string;
  /** Main department (shown with the title, used by default for bookings). */
  departmentId: string;
  /** Other departments the doctor also works in. */
  extraDepartmentIds?: string[];
  /** The doctor's name(s) in the clinic system when written differently there (one per line), for the dashboards. */
  pmsNames?: string;
  /** Short summary shown on the doctor card and at the top of the profile. */
  bioEn?: string;
  bioAr?: string;
  yearsExperience?: number;
  photoUrl?: string;
  /** Profile (CV) sections — one item per line. */
  qualificationsEn?: string;
  qualificationsAr?: string;
  experienceEn?: string;
  experienceAr?: string;
  servicesEn?: string;
  servicesAr?: string;
  achievementsEn?: string;
  achievementsAr?: string;
  languagesEn?: string;
  languagesAr?: string;
  /** Branch ids the doctor works at. */
  branchIds?: string[];
  /** Optional hours the doctor is in, per branch id (subset of branchIds). */
  hours?: Record<string, WeekSchedule>;
  /**
   * Coordinator's WhatsApp number: listed in the staff directory and
   * behind the "Contact coordination" button on the doctor's page.
   */
  coordinationNumber?: string;
  /** List the doctor in the staff coordination directory (default yes). */
  showInDirectory?: boolean;
  /** Show the "Contact coordination" WhatsApp button on the site (default yes). */
  showCoordinationOnSite?: boolean;
  /** Show this doctor's working days in the coordination directory (default yes; needs the directory-wide switch on too). */
  showHoursInDirectory?: boolean;
  /**
   * Working days per branch id, for the coordination directory only (days of the week, 0 = Sunday …
   * 6 = Saturday). Separate from `hours`, which is the website's; edited through the supervisor link.
   */
  directoryDays?: Record<string, number[]>;
  /** A leave for the coordination directory (YYYY-MM-DD; no «to»: until further notice). Edited through the supervisor link. */
  directoryLeave?: { from: string; to?: string; note?: string };
  /**
   * Call-center extension per branch id: new booking requests for this
   * doctor at that branch are assigned to it automatically.
   */
  extensions?: Record<string, string>;
  active: boolean;
};

export const PAGE_KEYS = [
  "home",
  "about",
  "departments",
  "doctors",
  "offers",
  "contact",
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

export type SiteSettings = {
  /** Legacy single home banner; superseded by banners.home. */
  bannerUrl?: string;
  banners?: Partial<Record<PageKey, string>>;
  /** Optional phone versions of the page banners (shown below 640px). */
  mobileBanners?: Partial<Record<PageKey, string>>;
  /** Show the full-width banner at the top of the home page (default on). */
  showHomeBanner?: boolean;
  /** Photo of a Dentera branch, shown beside the home page headline. */
  heroImageUrl?: string;
  /**
   * Keep the branch photo in the home headline's slideshow next to the
   * offers chosen for the home page (default on).
   */
  heroShowImage?: boolean;
  social?: SocialLinks;
  /**
   * Secret part of the staff directory link (/{locale}/directory/{key}).
   * Unset until generated in the control panel; regenerating revokes
   * the old link.
   */
  directoryKey?: string;
  /** Show doctors' working days in the coordination directory (default yes). */
  directoryShowHours?: boolean;
  /** The supervisor link may edit doctors' working days for the coordination directory (default yes). */
  supervisorCanEditHours?: boolean;
  /** Secret part of the call center's private bookings link. */
  bookingsKey?: string;
  /** Secret part of the staff price list link (/{locale}/prices/{key}). */
  pricesKey?: string;
  /** Secret part of the staff forms and letters archive link (/{locale}/forms/{key}). */
  formsKey?: string;
  /** Google Drive folder ids for the letters archive, per branch id. */
  archiveFolders?: Record<string, { outgoing?: string; incoming?: string }>;
  /** Choices for "الإدارة" on the outgoing letter form. */
  archiveDepartmentsOut?: string[];
  /** Choices for "الإدارة المختصة" on the incoming letter form. */
  archiveDepartmentsIn?: string[];
  /** Secret part of the supervisor's bookings link (can assign extensions). */
  bookingsSupervisorKey?: string;
  /** Secret part of the staff link for the Sehha platform requests (/{locale}/sehha/{key}). */
  sehhaKey?: string;
  /** The supervisor's link also shows the old Sehha spreadsheet's records (set in the control panel; default no). */
  sehhaOldForSupervisor?: boolean;
  /** The same for the staff link, to look up only (default no). */
  sehhaOldForStaff?: boolean;
  /** Home page sections switched off in the control panel. */
  hiddenHomeSections?: HomeSectionKey[];
  /** Home page section order set in the control panel. */
  homeSectionOrder?: HomeSectionKey[];
};

/** Home page sections, in the order they appear. */
export const HOME_SECTIONS = [
  "hero",
  "doctors",
  "departments",
  "payments",
  "branches",
  "testimonials",
  "partners",
  "why",
  "booking",
] as const;
export type HomeSectionKey = (typeof HOME_SECTIONS)[number];

/**
 * The saved section order, cleaned up: unknown keys dropped, and any
 * section missing from it (e.g. one added later) placed where it sits in
 * the default order.
 */
export function homeSectionOrder(saved: readonly string[] | undefined): HomeSectionKey[] {
  const known = (saved ?? []).filter(
    (key, i, all): key is HomeSectionKey =>
      (HOME_SECTIONS as readonly string[]).includes(key) && all.indexOf(key) === i
  );
  const order = [...known];
  HOME_SECTIONS.forEach((key, i) => {
    if (!order.includes(key)) order.splice(Math.min(i, order.length), 0, key);
  });
  return order;
}

/** A promotional offer: a home page banner that opens its own page. */
export type Offer = {
  id: string;
  titleEn: string;
  titleAr: string;
  /** One-line summary shown on the banner and offer cards. */
  summaryEn?: string;
  summaryAr?: string;
  /** What's included — one item per line. */
  detailsEn?: string;
  detailsAr?: string;
  /** Terms & conditions — one item per line. */
  termsEn?: string;
  termsAr?: string;
  /**
   * The offer's image: portrait 4:5 (1080 × 1350), the shape of the home
   * headline photo. (Older offers may have a wide image here.)
   */
  imageUrl?: string;
  /** Older offers: a 4:5 phone image, used before the wide one. */
  mobileImageUrl?: string;
  /** Prices in SAR; priceWas shows struck through with the discount. */
  priceNow?: number;
  priceWas?: number;
  /** Last day of the offer (YYYY-MM-DD); hidden from the site after it. */
  endsAt?: string;
  departmentId?: string;
  branchIds?: string[];
  /** Shown on the offers page (and reachable by its link). */
  active: boolean;
  /** Also in the home page banner; no value = shown (as before). */
  showOnHome?: boolean;
  /** Display order (lower first). */
  order?: number;
};

/** Home-page logo galleries a logo can belong to. */
export const LOGO_GROUPS = ["partners", "brands", "payments"] as const;
export type LogoGroup = (typeof LOGO_GROUPS)[number];

export type Partner = {
  id: string;
  /** Gallery the logo shows in (no value = partners). */
  group?: LogoGroup;
  nameEn: string;
  nameAr: string;
  logoUrl?: string;
  websiteUrl?: string;
  active: boolean;
};

/** One day's opening periods; times are "HH:MM" (24h). */
export type DayHours = {
  closed: boolean;
  periods: { from: string; to: string }[];
};

/** Seven days, indexed like Date.getDay() (0 = Sunday … 6 = Saturday). */
export type WeekSchedule = DayHours[];

export type Branch = {
  id: string;
  nameEn: string;
  nameAr: string;
  addressEn: string;
  addressAr: string;
  /** Google Maps link opened when the branch is clicked. */
  mapUrl: string;
  phone?: string;
  /** Weekly working hours, edited day by day in the control panel. */
  schedule?: WeekSchedule;
  /** Optional note under the hours, e.g. "Ramadan hours may differ". */
  hoursNoteEn?: string;
  hoursNoteAr?: string;
  /** Old free-text hours; shown only until a schedule is saved. */
  hoursEn?: string;
  hoursAr?: string;
  active: boolean;
};

/** Site text overrides edited from the control panel, keyed "section.key". */
export type ContentOverrides = {
  en?: Record<string, string>;
  ar?: Record<string, string>;
};

export type Database = {
  departments: Department[];
  doctors: Doctor[];
  settings: SiteSettings;
  partners: Partner[];
  branches: Branch[];
  content: ContentOverrides;
  offers: Offer[];
  /** Templates on the staff forms page, in display order. */
  staffForms: StaffForm[];
  /** Sections of the staff documents (policies, guides…), in display order. */
  docCategories: DocCategory[];
  /** Staff documents (links), each in a section. */
  staffDocuments: StaffDocument[];
  /** Last one-time data update applied (see lib/migrations.ts). */
  dataVersion?: number;
};

/** A staff form template (a Google Doc) on the private forms page. */
export type StaffForm = {
  id: string;
  /** Branch id it belongs to, or "both". */
  branch: string;
  nameAr: string;
  nameEn: string;
  /** The Google Docs document id (from its link). */
  docId: string;
  active: boolean;
};

/** The icon a documents section shows. */
export type DocCategoryIcon = "policies" | "guides" | "medical" | "file";

/** A section of the staff documents (e.g. السياسات واللوائح). */
export type DocCategory = {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: DocCategoryIcon;
};

/** A staff document: a link to it (Google Drive, Docs, or any https page). */
export type StaffDocument = {
  id: string;
  /** Section id. */
  category: string;
  titleAr: string;
  titleEn?: string;
  /** A short line under the title. */
  note?: string;
  /** Where it opens. */
  link: string;
  createdAt: string;
};

/** Where a booking request stands, as updated by the call center. */
export type BookingStatus =
  | "new"
  | "no_answer"
  | "contacted"
  | "callback"
  | "booked"
  | "cancelled";

/** An online appointment request from the website. */
export type Booking = {
  id: string;
  createdAt: string;
  name: string;
  /** Saudi mobile, 05XXXXXXXX. */
  phone: string;
  /** Requested department ("" when the patient isn't sure). */
  departmentId: string;
  /** Set when booked from a doctor's page. */
  doctorId?: string;
  /** Preferred branch (unset: any branch). */
  branchId?: string;
  /** Page the request was sent from, e.g. "home", "contact", "doctor". */
  source?: string;
  /** Set when sent from an offer's page: that offer. */
  offerId?: string;
  status: BookingStatus;
  note?: string;
  /** Name of the call-center agent who last updated it. */
  agent?: string;
  /** Call-center extension assigned to call the patient (see BOOKING_EXTENSIONS). */
  extension?: string;
  updatedAt?: string;
  history?: { status: BookingStatus; at: string; agent?: string; extension?: string }[];
};
