"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { showDate, type Post } from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { useConfirm } from "../ui";
import { useThumb } from "../photos/thumbs";
import { OPEN_POST, POSTS_CHANGED } from "./events";
import { tr } from "@/lib/imaging/lang";

/** The patient's saved posts (the «المنشورات» column); a post opens again in the composer. */
export function PostsList({ ctx, app }: { ctx: PatientContext; app: AppContext }) {
  const confirm = useConfirm();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const load = useCallback(() => void app.repo.listPosts(ctx.patient.id).then(setPosts).catch(() => setPosts([])), [app.repo, ctx.patient.id]);
  useEffect(() => {
    load();
    window.addEventListener(POSTS_CHANGED, load);
    return () => window.removeEventListener(POSTS_CHANGED, load);
  }, [load]);
  if (!posts) return <p className="im-muted px-2 py-3 text-xs">{tr("جارٍ التحميل…")}</p>;
  if (!posts.length) return <p className="im-muted px-2 py-4 text-xs">{tr("لا توجد منشورات بعد. أنشئ منشوراً من زر «إنشاء منشور».")}</p>;
  return (
    <ul className="grid grid-cols-2 gap-2">
      {posts.map((p) => (
        <PostItem
          key={p.id}
          p={p}
          ctx={ctx}
          app={app}
          onDelete={async () => {
            if (!(await confirm({ title: tr("حذف المنشور"), text: tr("يُنقل المنشور وصورته إلى سلة Google Drive."), ok: tr("حذف"), danger: true }))) return;
            if (p.imageId) await app.repo.trashFile(p.imageId).catch(() => undefined);
            await app.repo.deletePost(ctx.patient.id, p.id);
            load();
          }}
        />
      ))}
    </ul>
  );
}
function PostItem({ p, ctx, app, onDelete }: { p: Post; ctx: PatientContext; app: AppContext; onDelete: () => void }) {
  const file = ctx.files.find((f) => f.id === p.imageId);
  const url = useThumb(app.repo, file);
  return (
    <li className="group relative">
      <button className="block aspect-square w-full overflow-hidden rounded-lg bg-[var(--im-surface-2)]" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_POST, { detail: p }))} aria-label={tr("فتح المنشور")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      </button>
      <p className="im-muted mt-0.5 text-[10px]" dir="ltr">
        {showDate(p.updatedAt)}
      </p>
      <button className="absolute end-1 top-1 hidden rounded-md bg-black/50 p-1 text-white group-hover:block" onClick={onDelete} aria-label={tr("حذف المنشور")}>
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}
