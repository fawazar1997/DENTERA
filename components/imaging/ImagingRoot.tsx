"use client";

import { ImagingApp } from "./ImagingApp";
import { VisitTabs } from "./VisitTabs";

/** The whole app for the browser (the page itself only checks the link and the session). */
export function ImagingRoot({ linkKey, local }: { linkKey: string; local?: boolean }) {
  return <ImagingApp linkKey={linkKey} local={local} renderTab={(tab, ctx, app) => <VisitTabs tab={tab} ctx={ctx} app={app} />} />;
}
