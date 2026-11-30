// Doctors' commissions: the rules of each doctor, a month's figures and
// manual items, and the calculation's result. Rates and amounts live only in
// the private store (finance/commissions/…), never in the code.

export type CommBranch = "abha" | "khamis";

/** An amount with its name (a lab invoice, an item deducted before the rate, a fixed item). */
export type NamedAmount = { name: string; amount: number };

/** One doctor's rules (Control Panel → نسب الأطباء, or the rules Excel). */
export type CommDoctor = {
  id: string;
  /** As written in the rules (Arabic), e.g. «د. أمل شيبان». */
  name: string;
  branch: CommBranch;
  /** 0.45 = 45%. */
  rate: number;
  /** Monthly operating fee, deducted before the rate (0: none). */
  fee: number;
  /** Implants (count × price) are deducted before the rate. */
  implantsBeforeRate: boolean;
  /** The rate amount is never negative (0 when the base is below zero). */
  noNegative: boolean;
  /** Names of the items deducted before the rate (their amounts are entered each month). */
  preItems: string[];
  /** External labs (their invoices are entered each month). */
  labs: string[];
  /** Items deducted in full each month, with their usual amount (changeable per month). */
  fixed: NamedAmount[];
  /** The doctor's names in the clinic system's and the accounting system's reports. */
  pmsNames: string[];
  /** The secret part of the doctor's private link (/doctor/<key>). */
  key?: string;
  active: boolean;
};

export type CommSettings = {
  /** The doctor's share of materials and external labs (0.5 = 50%). */
  materialsShare: number;
  /** Implant types and their prices (deducted before the rate for the doctors it applies to). */
  implants: NamedAmount[];
  /** A negative month carried to the next one (not decided yet: off). */
  carryNegative: boolean;
};

export type CommRules = { doctors: CommDoctor[]; settings: CommSettings; updatedAt?: string };

/** A month's manual items for one doctor. */
export type CommManual = {
  labs: NamedAmount[];
  /** Implant counts by type name. */
  implants: Record<string, number>;
  preItems: NamedAmount[];
  /** This month's fixed items (missing: the doctor's usual ones). A 0 amount skips an item. */
  fixed?: NamedAmount[];
  note?: string;
  updatedAt?: string;
};

/** Where a month's report figures came from. */
export type CommSource = { source: "robot" | "upload"; at: string };

/** One doctor's month, every line of it. */
export type CommLine = {
  doctorId: string;
  name: string;
  branch: CommBranch;
  revenue: number;
  tax: number;
  netRevenue: number;
  fee: number;
  implants: { name: string; count: number; price: number }[];
  implantsCost: number;
  preItems: NamedAmount[];
  preTotal: number;
  /** Net revenue less everything deducted before the rate. */
  base: number;
  rate: number;
  noNegative: boolean;
  rateAmount: number;
  materials: number;
  labs: NamedAmount[];
  labsTotal: number;
  shareRate: number;
  share: number;
  fixed: NamedAmount[];
  fixedTotal: number;
  /** What is due to the doctor (negative: nothing due, the month ended below zero). */
  net: number;
  /** No revenue figures for the month yet. */
  noIncome: boolean;
};

export type CommPayment = { paidOn: string; amount: number; ref?: string; by?: string };

/** A month's file (finance/commissions/<YYYY-MM>.json). */
export type CommMonth = {
  month: string;
  /** Doctors Income Report: PatientNet and TaxAmount per name as written in the report. */
  income?: CommSource & { byName: Record<string, { patientNet: number; tax: number }> };
  /** Released Items Report: the Total per name. */
  materials?: CommSource & { byName: Record<string, number> };
  manual: Record<string, CommManual>;
  approved?: { at: string; by: string; lines: Record<string, CommLine> };
  payments: Record<string, CommPayment>;
};

export const DEFAULT_COMM_SETTINGS: CommSettings = {
  materialsShare: 0.5,
  implants: [
    { name: "BioHorizon", amount: 580 },
    { name: "Straumann", amount: 950 },
    { name: "DS Prime Taper", amount: 650 },
  ],
  carryNegative: false,
};
