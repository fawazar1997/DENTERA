"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { setImagingLang, type ImagingLang } from "@/lib/imaging/lang";

/**
 * The imaging app, in the browser only. The language is set before the app's modules load, so every
 * text (including the lists of names) comes in that language.
 */
export function ImagingEntry({ linkKey, local, signedIn, lang }: { linkKey: string; local?: boolean; signedIn: boolean; lang: ImagingLang }) {
  const App = useMemo(() => {
    setImagingLang(lang);
    return signedIn
      ? dynamic(() => import("./ImagingRoot").then((m) => m.ImagingRoot), { ssr: false })
      : dynamic(() => import("./ImagingLogin").then((m) => m.ImagingLogin), { ssr: false });
  }, [lang, signedIn]);
  return <App linkKey={linkKey} local={local} />;
}
