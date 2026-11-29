import fs from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { isBlobConfigured } from "./blob";
import { readBlobJson, writeBlobJson } from "./privateBlob";
import { getSettings } from "./db";
import { readFirstSheet } from "./spreadsheet";
import { headerWorkbook } from "./xlsxWrite";
import type { Dictionary } from "./dictionaries";
import type { Locale } from "./i18n";
import type { PriceListLabels } from "@/components/PriceListView";

// The clinic's internal price list, for staff only. It's uploaded as an
// Excel file in the control panel and kept in the private store (never in
// the code, which is public), and shown on a private link like the
// coordination directory.

export type PriceItem = { code: string; nameEn: string; nameAr: string; price: number };
export type PriceSection = { nameEn: string; nameAr: string; items: PriceItem[] };
export type PriceList = { sections: PriceSection[]; updatedAt: string };

const PRICES_PATH = "data/prices.json";
const CACHE_TAG = "dentera-prices";
const LOCAL_PATH = path.join(process.cwd(), "data", "prices.local.json");

/** True when `key` matches the price list link saved in the control panel. */
export async function isValidPricesKey(key: string): Promise<boolean> {
  const saved = (await getSettings()).pricesKey;
  if (!saved || !key) return false;
  const a = Buffer.from(saved);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readPriceList(): Promise<PriceList | null> {
  if (!isBlobConfigured()) {
    try {
      return JSON.parse(fs.readFileSync(LOCAL_PATH, "utf-8")) as PriceList;
    } catch {
      return null;
    }
  }
  return (await readBlobJson<PriceList>(PRICES_PATH))?.data ?? null;
}

const readPriceListCached = unstable_cache(readPriceList, [CACHE_TAG], { tags: [CACHE_TAG] });

/** The saved price list (null until one is uploaded). */
export async function getPriceList(): Promise<PriceList | null> {
  return isBlobConfigured() ? readPriceListCached() : readPriceList();
}

/** Replaces the whole price list. */
export async function savePriceList(list: PriceList): Promise<void> {
  if (isBlobConfigured()) await writeBlobJson(PRICES_PATH, list);
  else fs.writeFileSync(LOCAL_PATH, JSON.stringify(list, null, 2));
  revalidateTag(CACHE_TAG);
}

// --- Excel import ---

/**
 * Sections for the PMS's services export, from its «Sub Group» (its main
 * «Group» — General / Root / Crown / Surface — is a tooth-chart category).
 * A sub-group named General takes its group into account.
 */
const PMS_SECTIONS: { match: string[]; en: string; ar: string }[] = [
  { match: ["general>general", "prosthodontics"], en: "Consultations, X-rays & general services", ar: "الكشف والأشعة والخدمات العامة" },
  { match: ["pediatric"], en: "Pediatric dentistry", ar: "أسنان الأطفال" },
  { match: ["root>general", "filled"], en: "Root canal treatment", ar: "علاج العصب والجذور" },
  { match: ["postcore"], en: "Posts & cores", ar: "الأوتاد والقلوب" },
  { match: ["surface"], en: "Fillings", ar: "الحشوات" },
  { match: ["crown"], en: "Crowns & inlays", ar: "التيجان والحشوات المصبوبة" },
  { match: ["veneer"], en: "Veneers", ar: "الفينير" },
  { match: ["bridge"], en: "Bridges & dentures", ar: "الجسور والأطقم" },
  { match: ["implant"], en: "Implants & bone grafting", ar: "الزراعة وزراعة العظم" },
  { match: ["perio", "surgery & perio"], en: "Gums & surgery", ar: "اللثة والجراحة" },
  { match: ["extraction"], en: "Extractions", ar: "الخلع" },
  { match: ["orthodontics"], en: "Orthodontics", ar: "التقويم" },
  { match: ["dental lab"], en: "Dental lab", ar: "المعمل" },
];

function pmsSection(group: string, sub: string): { en: string; ar: string } {
  const g = group.trim().toLowerCase();
  const s = sub.trim().toLowerCase();
  const key = s === "general" ? `${g}>general` : s;
  const found = PMS_SECTIONS.find((x) => x.match.includes(key)) ?? (s === "general" ? PMS_SECTIONS[0] : undefined);
  const name = sub.trim() || group.trim() || "Other";
  return found ?? { en: name, ar: name };
}

const price = (text: string | undefined) => Number((text ?? "").replace(/[,\s]/g, ""));

/**
 * The PMS's services export (a header row with «Service Code», «Service
 * Name», «Price»…): columns found by their header, active services only,
 * grouped into sections by sub-group. Null when the file isn't one.
 */
function parsePmsServices(rows: Record<string, string>[]): PriceSection[] | null {
  const headerAt = rows.findIndex((r) => Object.values(r).some((v) => v.trim().toLowerCase() === "service code"));
  if (headerAt < 0) return null;
  const col: Record<string, string> = {};
  for (const [letter, text] of Object.entries(rows[headerAt])) col[text.trim().toLowerCase()] = letter;
  const c = {
    code: col["service code"],
    en: col["service name"],
    ar: col["service name arabic"],
    price: col["price"],
    group: col["group"],
    sub: col["sub group"],
    status: col["status"],
  };
  if (!c.code || !c.price || !(c.en || c.ar)) return null;
  const sections: PriceSection[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const code = (row[c.code] ?? "").trim();
    const amount = price(row[c.price]);
    if (!code || !Number.isFinite(amount) || !(row[c.en] || row[c.ar])) continue;
    if (c.status && row[c.status] && row[c.status].trim().toLowerCase() !== "active") continue;
    const { en, ar } = pmsSection(row[c.group] ?? "", row[c.sub] ?? "");
    let section = sections.find((s) => s.nameEn === en);
    if (!section) sections.push((section = { nameEn: en, nameAr: ar, items: [] }));
    section.items.push({ code, nameEn: (row[c.en] ?? "").trim(), nameAr: (row[c.ar] ?? "").trim(), price: amount });
  }
  return sections;
}

/**
 * Reads the price list from an Excel file, in either layout:
 * - the clinic's (and the control panel's template): columns A code,
 *   B English name, C price, D Arabic name; a row with no code and text in
 *   B and C starts a section (B English, C Arabic); anything else (titles,
 *   the header row, signatures) is skipped;
 * - the PMS's services export, as it is (see parsePmsServices).
 */
export function parsePriceWorkbook(file: Uint8Array): PriceList {
  const rows = readFirstSheet(file);
  let sections = parsePmsServices(rows);
  if (!sections) {
    sections = [];
    for (const row of rows) {
      const code = row.A ?? "";
      const amount = price(row.C);
      if (/^\d+$/.test(code) && Number.isFinite(amount) && (row.B || row.D)) {
        if (sections.length === 0) sections.push({ nameEn: "", nameAr: "", items: [] });
        sections[sections.length - 1].items.push({
          code,
          nameEn: row.B ?? "",
          nameAr: row.D ?? "",
          price: amount,
        });
      } else if (!code && row.B && row.C && !Number.isFinite(Number(row.C))) {
        sections.push({ nameEn: row.B, nameAr: row.C, items: [] });
      }
    }
  }
  const kept = sections.filter((s) => s.items.length > 0);
  if (kept.reduce((n, s) => n + s.items.length, 0) === 0) throw new Error("no-items");
  return { sections: kept, updatedAt: new Date().toISOString() };
}

/** Header of the price list template (the clinic's layout). */
const TEMPLATE_HEADERS = { ar: ["الكود", "الاسم بالإنجليزي", "السعر", "الاسم بالعربي"], en: ["Code", "English name", "Price", "Arabic name"] };

/**
 * The price list as an Excel file in the clinic's layout, to edit and upload
 * again: the saved list, or an example section when there is none.
 */
export function priceListWorkbook(list: PriceList | null, locale: Locale): Uint8Array {
  const rows: { cells: (string | number)[]; bold?: boolean }[] = [];
  const sections = list?.sections.length
    ? list.sections
    : [{ nameEn: "General", nameAr: "عام", items: [{ code: "1000", nameEn: "Dentist consultation", nameAr: "استشارة طبيب أسنان", price: 60 }] }];
  for (const section of sections) {
    const en = section.nameEn || section.nameAr || "Services";
    // A section row: column C must hold text for it to be read as a section.
    rows.push({ cells: ["", en, section.nameAr || en, ""], bold: true });
    for (const item of section.items) rows.push({ cells: [item.code, item.nameEn, item.price, item.nameAr] });
  }
  return headerWorkbook({
    sheet: locale === "ar" ? "قائمة الأسعار" : "Price list",
    headers: TEMPLATE_HEADERS[locale === "ar" ? "ar" : "en"],
    widths: [12, 52, 12, 52],
    textColumns: [0],
    rtl: locale === "ar",
    rows,
  });
}

/** The price list page's texts, from the site dictionary. */
export function priceListLabels(dict: Dictionary, locale: Locale, list: PriceList): PriceListLabels {
  const a = dict.admin;
  return {
    updatedAt: new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Riyadh",
    }).format(new Date(list.updatedAt)),
    search: a.pricesSearch,
    allSections: a.pricesAllSections,
    code: a.pricesCode,
    currency: a.pricesCurrency,
    results: a.pricesResults,
    noMatches: a.pricesNoMatches,
    updated: a.pricesUpdated,
  };
}
