// Dentera Imaging (ملف التصوير): the case record's data, shared by the browser and the server.
// Everything lives in the clinic's Google Drive (one folder chosen in the control panel).

export type Branch = "abha" | "khamis";
export type TreatmentStatus = "registration" | "active" | "finished";
export type VisitType = "consultation" | "records" | "followup" | "debond" | "retention";

export type SlotId =
  | "ex_front"
  | "ex_smile"
  | "ex_profile"
  | "occ_upper"
  | "smile_zoom"
  | "occ_lower"
  | "in_right"
  | "in_front"
  | "in_left"
  | "xr_opg"
  | "xr_ceph";

export type FileKind = "photo" | "xray" | "scan" | "studyModel" | "report" | "tracing" | "post";
export type Jaw = "upper" | "lower" | "bite" | "other";

export interface Patient {
  id: string;
  /** رقم الملف: the Dentera PMS file number (unique). */
  fileNo: string;
  name: string;
  gender?: "m" | "f";
  birthDate?: string;
  doctor: string;
  branch: Branch;
  status: TreatmentStatus;
  /** YYYY-MM-DD the current status started. */
  statusSince: string;
  notes?: string;
  /** Case type (e.g. «الصنف الثاني — هيكلي»), from the list kept in the settings. */
  caseType?: string;
  /** When the patient's written consent to publishing was recorded (post composer). */
  consentAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
  /** Drive's version of patient.json when read (for the conflict check). */
  version?: string;
}

export interface Visit {
  id: string;
  patientId: string;
  /** YYYY-MM-DD. */
  date: string;
  type: VisitType;
  label: string;
  notes?: string;
  createdAt: string;
  createdBy?: string;
  updatedBy?: string;
  version?: string;
}

export interface StoredFile {
  /** The Drive file id. */
  id: string;
  patientId: string;
  visitId: string;
  kind: FileKind;
  slot?: SlotId | null;
  jaw?: Jaw;
  compressed?: { codec: "draco"; originalBytes: number; storedBytes: number };
  /** The original scan file, kept next to the compressed one («حفظ الأصل»). */
  original?: boolean;
  /** Mesh details (scans and study models). */
  triangles?: number;
  /** Study models: checked closed (printable) when made. */
  watertight?: boolean;
  fileName: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  /** Display transform kept with the file (photos and X-rays). */
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  createdAt: string;
  createdBy?: string;
}

export type Pt = { x: number; y: number };

export const LANDMARKS = ["S", "N", "Or", "Po", "A", "B", "Pog", "Gn", "Me", "Go", "Ar", "Co", "ANS", "PNS", "U1T", "U1A", "L1T", "L1A"] as const;
export type LandmarkId = (typeof LANDMARKS)[number];

export interface CephRecord {
  visitId: string;
  patientId: string;
  fileId: string;
  points: Partial<Record<LandmarkId, Pt & { source?: "auto" | "manual" }>>;
  calibration?: { p1: Pt; p2: Pt; mm: number };
  updatedAt: string;
  updatedBy?: string;
  version?: string;
}

export interface Post {
  id: string;
  patientId: string;
  mode: "beforeAfter" | "single";
  layout: "stacked" | "sideBySide";
  size: "post" | "story" | "web";
  before?: { visitId: string; fileId: string; panX: number; panY: number; zoom: number };
  after?: { visitId: string; fileId: string; panX: number; panY: number; zoom: number };
  labels: { before: string; after: string };
  doctorLine?: string;
  brandFrame: boolean;
  /** The exported image in Drive. */
  imageId?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  version?: string;
}

export const BRANCH_NAMES: Record<Branch, string> = { abha: "أبها", khamis: "خميس مشيط" };
export const STATUS_NAMES: Record<TreatmentStatus, string> = { registration: "تسجيل", active: "نشط", finished: "منتهٍ" };
export const VISIT_TYPE_NAMES: Record<VisitType, string> = {
  consultation: "استشارة",
  records: "سجلات",
  followup: "متابعة",
  debond: "فك التقويم",
  retention: "تثبيت",
};

/** The 9 photo slots in grid order (start → end, row by row). */
export const PHOTO_SLOTS: { id: SlotId; name: string; file: string }[] = [
  { id: "ex_front", name: "أمامي", file: "01-أمامي" },
  { id: "ex_smile", name: "أمامي مبتسم", file: "02-أمامي مبتسم" },
  { id: "ex_profile", name: "جانبي أيمن", file: "03-جانبي أيمن" },
  { id: "occ_upper", name: "إطباقي علوي", file: "04-إطباقي علوي" },
  { id: "smile_zoom", name: "ابتسامة مقرّبة", file: "05-ابتسامة مقربة" },
  { id: "occ_lower", name: "إطباقي سفلي", file: "06-إطباقي سفلي" },
  { id: "in_right", name: "داخل الفم يمين", file: "07-داخل الفم يمين" },
  { id: "in_front", name: "داخل الفم أمامي", file: "08-داخل الفم أمامي" },
  { id: "in_left", name: "داخل الفم يسار", file: "09-داخل الفم يسار" },
];
export const XRAY_SLOTS: { id: SlotId; name: string; file: string }[] = [
  { id: "xr_opg", name: "بانوراما OPG", file: "OPG" },
  { id: "xr_ceph", name: "سيفالومتري جانبي", file: "Ceph" },
];
export const SLOT_NAMES: Record<SlotId, string> = Object.fromEntries([...PHOTO_SLOTS, ...XRAY_SLOTS].map((s) => [s.id, s.name])) as Record<SlotId, string>;

/** The visit's Drive sub-folders. */
export const VISIT_FOLDERS = {
  photo: "صور",
  xray: "أشعة",
  unsorted: "غير مصنف",
  scan: "مسح",
  studyModel: "نماذج دراسية",
  analysis: "تحليل",
  report: "تقارير",
} as const;

export const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/** "منذ 3 أشهر" / "منذ 12 يوماً" from a YYYY-MM-DD date. */
export function sinceText(date: string, now = today()): string {
  const days = Math.max(0, Math.round((Date.parse(now) - Date.parse(date)) / 86400_000));
  if (days < 31) return days === 0 ? "منذ اليوم" : days === 1 ? "منذ يوم" : days === 2 ? "منذ يومين" : `منذ ${days} ${days <= 10 ? "أيام" : "يوماً"}`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return months === 1 ? "منذ شهر" : months === 2 ? "منذ شهرين" : `منذ ${months} ${months <= 10 ? "أشهر" : "شهراً"}`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return `منذ ${years === 1 ? "سنة" : years === 2 ? "سنتين" : `${years} سنوات`}${rest ? ` و${rest === 1 ? "شهر" : rest === 2 ? "شهرين" : `${rest} أشهر`}` : ""}`;
}

/** YYYY/MM/DD as the UI shows dates. */
export const showDate = (d?: string) => (d ? d.slice(0, 10).replace(/-/g, "/") : "—");

/** The case types offered until the clinic edits the list. */
export const DEFAULT_CASE_TYPES = ["الصنف الأول — سني", "الصنف الأول — هيكلي", "الصنف الثاني — هيكلي", "الصنف الثالث — هيكلي"];
/** Patients page tabs: consultations (registration) and treatment (active or finished). */
export const inTreatment = (p: Pick<Patient, "status">) => p.status !== "registration";
export const initials = (name: string) =>
  name
    .replace(/^(د\.|د |dr\.?\s)/i, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join(" ");
