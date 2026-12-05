"use client";

import type { ReactNode } from "react";
import type { AppContext } from "./ImagingApp";
import type { PatientContext, VisitTab } from "./PatientPage";
import { FilesTab, SlotsTab, XraysTab } from "./photos/Slots";
import { ScansTab } from "./scans/ScansTab";
import "./scans/scanUpload";

/** One visit tab. */
export function VisitTabs({ tab, ctx, app }: { tab: VisitTab; ctx: PatientContext; app: AppContext }): ReactNode {
  if (tab === "slots") return <SlotsTab ctx={ctx} app={app} />;
  if (tab === "xrays") return <XraysTab ctx={ctx} app={app} />;
  if (tab === "files") return <FilesTab ctx={ctx} app={app} />;
  if (tab === "scans") return <ScansTab ctx={ctx} app={app} />;
  const empty: Record<VisitTab, string> = { files: "", slots: "", xrays: "", scans: "المسح ثلاثي الأبعاد.", ceph: "التحليل السيفالومتري." };
  return <div className="im-card im-muted p-8 text-center text-sm">{empty[tab]}</div>;
}
