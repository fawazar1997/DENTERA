// The imaging app's language. The app runs only in the browser and each language has its own
// address (/imaging/… or /en/imaging/…), so the language is set once, before the app's modules load
// (components/imaging/ImagingEntry.tsx), and every text goes through tr(). The server never sets it
// (it stays Arabic there, e.g. for Drive folder names).

import { EN } from "./en";

export type ImagingLang = "ar" | "en";
let lang: ImagingLang = "ar";

export function setImagingLang(l: ImagingLang) {
  lang = l;
}
export const isEn = () => lang === "en";
export const imagingLang = () => lang;

/** The text in the current language (the Arabic is the key); {0}, {1}… take the values given. */
export function tr(text: string, ...values: (string | number | undefined | null)[]): string {
  const out = lang === "en" ? EN[text] ?? text : text;
  return values.length ? out.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? "")) : out;
}
