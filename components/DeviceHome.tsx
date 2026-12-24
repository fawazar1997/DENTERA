"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { localePath, type Locale } from "@/lib/i18n";
import { HOME_PILL } from "./HeaderNav";

const KEY = "dentera-home";

/** On a home page (administrative systems, supervisor): remembers it on this device, for the pages opened from it. */
export function RememberHome({ path }: { path: string }) {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, path);
    } catch {
      // Not remembered: those pages just don't show the button.
    }
  }, [path]);
  return null;
}

/**
 * The button back to the home page this device came from. The page itself never carries that
 * private link: someone who was only given this page's link doesn't get the other one with it.
 */
export function DeviceHome({ locale, labels }: { locale: Locale; labels: { systems: string; supervisor: string } }) {
  const [path, setPath] = useState("");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) ?? "";
      if (/^\/(systems|supervisor)\/[\w-]+$/.test(saved)) setPath(saved);
    } catch {
      // No storage: no button.
    }
  }, []);
  if (!path) return null;
  return (
    <Link href={localePath(locale, path)} className={HOME_PILL}>
      <LayoutGrid className="h-4 w-4 flex-shrink-0" />
      {path.startsWith("/supervisor") ? labels.supervisor : labels.systems}
    </Link>
  );
}
