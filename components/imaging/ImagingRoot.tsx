"use client";

import { ImagingApp } from "./ImagingApp";
import { VisitTabs } from "./VisitTabs";
import { HeaderActions } from "./HeaderActions";
import { PostsList } from "./posts/PostsList";

/** The whole app for the browser (the page itself only checks the link and the session). */
export function ImagingRoot({ linkKey, local }: { linkKey: string; local?: boolean }) {
  return (
    <ImagingApp
      linkKey={linkKey}
      local={local}
      renderTab={(tab, ctx, app) => <VisitTabs tab={tab} ctx={ctx} app={app} />}
      renderActions={(ctx, app) => <HeaderActions ctx={ctx} app={app} />}
      renderPosts={(ctx, app) => <PostsList ctx={ctx} app={app} />}
    />
  );
}
