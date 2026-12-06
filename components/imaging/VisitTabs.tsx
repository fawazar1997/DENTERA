"use client";

import type { ReactNode } from "react";
import type { AppContext } from "./ImagingApp";
import type { PatientContext, VisitTab } from "./PatientPage";
import { FilesTab, SlotsTab, XraysTab } from "./photos/Slots";
import dynamic from "next/dynamic";
import { tr } from "@/lib/imaging/lang";
import "./scans/scanUpload";

// three.js is loaded only when the 3D tab opens.
const ScansTab = dynamic(() => import("./scans/ScansTab").then((m) => m.ScansTab), { ssr: false, loading: () => <p className="im-muted p-8 text-center text-sm">{tr("جارٍ التحميل…")}</p> });

/** One visit tab. */
export function VisitTabs({ tab, ctx, app }: { tab: VisitTab; ctx: PatientContext; app: AppContext }): ReactNode {
  if (tab === "slots") return <SlotsTab ctx={ctx} app={app} />;
  if (tab === "xrays") return <XraysTab ctx={ctx} app={app} />;
  if (tab === "files") return <FilesTab ctx={ctx} app={app} />;
  if (tab === "scans") return <ScansTab ctx={ctx} app={app} />;
  const empty: Record<VisitTab, string> = { files: "", slots: "", xrays: "", scans: "", ceph: "" };
  return <div className="im-card im-muted p-8 text-center text-sm">{empty[tab]}</div>;
}
