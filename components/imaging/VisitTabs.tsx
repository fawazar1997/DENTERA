"use client";

import type { ReactNode } from "react";
import type { AppContext } from "./ImagingApp";
import type { PatientContext, VisitTab } from "./PatientPage";

/** One visit tab (the pages fill in phase by phase). */
export function VisitTabs({ tab, ctx, app }: { tab: VisitTab; ctx: PatientContext; app: AppContext }): ReactNode {
  void app;
  void ctx;
  const empty: Record<VisitTab, string> = {
    files: "كل ملفات الزيارة تظهر هنا.",
    slots: "خانات الصور التسع لهذه الزيارة.",
    xrays: "البانوراما والسيفالومتري.",
    scans: "المسح ثلاثي الأبعاد.",
    ceph: "التحليل السيفالومتري.",
  };
  return <div className="im-card im-muted p-8 text-center text-sm">{empty[tab]}</div>;
}
