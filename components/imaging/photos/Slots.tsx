"use client";

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Expand,
  FileQuestion,
  FlipHorizontal,
  ImagePlus,
  MoreVertical,
  Replace,
  RotateCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { transformOf } from "@/lib/imaging/client/images";
import { RepoError } from "@/lib/imaging/client/repo";
import {
  PHOTO_SLOTS,
  SLOT_NAMES,
  XRAY_SLOTS,
  type SlotId,
  type StoredFile,
} from "@/lib/imaging/types";
import type { AppContext } from "../ImagingApp";
import type { PatientContext } from "../PatientPage";
import { errorText, useConfirm, useToast } from "../ui";
import { Lightbox } from "./Lightbox";
import { SlotArt } from "./SlotArt";
import { useObjectUrl, useThumb, useThumbState } from "./thumbs";
import {
  DRAG_TYPE,
  pickFiles,
  uploadBatch,
  uploadToSlot,
  visitFiles,
  type Sorted,
} from "./upload";
import { tr } from "@/lib/imaging/lang";

type Ops = {
  ctx: PatientContext;
  app: AppContext;
  open: (f: StoredFile) => void;
  /** After a change that needs the list reloaded. */
  run: (fn: () => Promise<unknown>, done?: string) => Promise<void>;
};

function useOps(ctx: PatientContext, app: AppContext) {
  const toast = useToast();
  const [lightbox, setLightbox] = useState<{
    files: StoredFile[];
    start: number;
  } | null>(null);
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      await ctx.reloadFiles();
      if (done) toast(done);
    } catch (e) {
      toast(
        e instanceof Error && e.message === "not-image"
          ? tr("هذا الملف ليس صورة.")
          : errorText(e instanceof RepoError ? e.code : ""),
        "error",
      );
    }
  };
  const viewable = () => {
    const vf = visitFiles(ctx).filter((f) => /^image\//.test(f.mime));
    const order = [...PHOTO_SLOTS, ...XRAY_SLOTS].map((s) => s.id);
    return vf.sort(
      (a, b) =>
        (a.slot ? order.indexOf(a.slot) : 99) -
        (b.slot ? order.indexOf(b.slot) : 99),
    );
  };
  const open = (f: StoredFile) => {
    const list = viewable();
    setLightbox({
      files: list,
      start: Math.max(
        0,
        list.findIndex((x) => x.id === f.id),
      ),
    });
  };
  const box = lightbox && (
    <Lightbox
      repo={app.repo}
      files={lightbox.files}
      start={lightbox.start}
      onClose={() => setLightbox(null)}
    />
  );
  return { ops: { ctx, app, open, run } as Ops, box };
}

const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes("Files");
const hasOurs = (e: DragEvent) => [...e.dataTransfer.types].includes(DRAG_TYPE);

/** One slot: an outline drawing while empty; the photo (draggable) when filled; drop to fill or swap. */
function SlotCell({
  slot,
  file,
  ops,
  tall,
  wide,
}: {
  slot: SlotId;
  file?: StoredFile;
  ops: Ops;
  tall?: boolean;
  wide?: boolean;
}) {
  const { ctx, app } = ops;
  const confirm = useConfirm();
  const [over, setOver] = useState(false);
  const [menu, setMenu] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  // The menu closes on a click outside it, or Esc (not on mouse-leave: tablets have no hover).
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !cardRef.current?.contains(e.target as Node)) {
        setMenu(false);
        setMoveMenu(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);
  const [moveMenu, setMoveMenu] = useState(false);
  const { url: thumb, failed: noThumb } = useThumbState(app.repo, file);
  const pending = app.pending.find(
    (p) => p.meta.visitId === ctx.visit?.id && p.meta.slot === slot,
  );
  const pendingUrl = useObjectUrl(pending?.thumb);
  const pick = async () => {
    const [f] = await pickFiles("image/*", false);
    if (f) await ops.run(() => uploadToSlot(f, slot, ctx, app));
  };
  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    if (id) {
      if (id !== file?.id) await ops.run(() => app.repo.assignSlot(id, slot));
      return;
    }
    const f = [...e.dataTransfer.files][0];
    if (f) await ops.run(() => uploadToSlot(f, slot, ctx, app));
  };
  const name = SLOT_NAMES[slot];
  const aspect = wide ? "aspect-[2/1]" : tall ? "aspect-[4/5]" : "aspect-[4/3]";
  const others = [
    ...(slot.startsWith("xr_") ? XRAY_SLOTS : PHOTO_SLOTS),
  ].filter((s) => s.id !== slot);
  return (
    <figure className="min-w-0">
      <div
        ref={cardRef}
        className={`group relative rounded-xl border border-dashed ${aspect} ${over ? "im-dropzone" : ""}`}
        style={{
          background: "var(--im-surface-2)",
          borderColor: "var(--im-line)",
        }}
        onDragOver={(e) => {
          if (hasFiles(e) || hasOurs(e)) {
            e.preventDefault();
            e.stopPropagation();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => void onDrop(e)}
        data-slot={slot}
      >
        {file ? (
          <>
            <button
              className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-xl bg-[var(--im-surface-2)]"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, file.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onClick={() => ops.open(file)}
              aria-label={tr("{0}: عرض بالحجم الكامل", name)}
            >
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumb}
                  alt={name}
                  draggable={false}
                  className="h-full w-full object-cover"
                  style={{ transform: transformOf(file) }}
                />
              ) : noThumb ? (
                <span className="flex flex-col items-center gap-1 p-2 text-center">
                  <FileQuestion className="im-muted h-7 w-7" />
                  <span className="im-ink2 max-w-full truncate text-[11px] font-semibold" dir="ltr">
                    {file.fileName}
                  </span>
                  <span className="im-muted text-[10px]">{tr("لا تتوفر معاينة")}</span>
                </span>
              ) : (
                <span className="im-muted text-xs">{tr("جارٍ التحميل…")}</span>
              )}
            </button>
            <button
              className="absolute end-1 top-1 flex h-9 w-9 items-center justify-center rounded-lg bg-black/45 text-white hover:bg-black/65"
              onClick={() => setMenu((m) => !m)}
              aria-label={tr("خيارات {0}", name)}
              aria-haspopup="menu"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menu && (
              // Phones: a sheet at the bottom of the screen (a menu beside a small slot would run off it).
              <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" onClick={() => setMenu(false)} aria-hidden="true" />
            )}
            {menu && (
              <div
                role="menu"
                className="im-card fixed inset-x-2 bottom-2 z-50 max-h-[70vh] overflow-y-auto p-1.5 text-[15px] shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:end-1 sm:top-11 sm:z-30 sm:max-h-[60vh] sm:w-52 sm:p-1 sm:text-sm"
              >
                {moveMenu ? (
                  <>
                    {others.map((s) => (
                      <button
                        key={s.id}
                        role="menuitem"
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start hover:bg-[var(--im-surface-2)]"
                        onClick={() => (
                          setMenu(false),
                          setMoveMenu(false),
                          void ops.run(() => app.repo.assignSlot(file.id, s.id))
                        )}
                      >
                        {s.name}
                      </button>
                    ))}
                    <button
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start hover:bg-[var(--im-surface-2)]"
                      onClick={() => (
                        setMenu(false),
                        setMoveMenu(false),
                        void ops.run(() => app.repo.assignSlot(file.id, null))
                      )}
                    >
                      {tr("غير مصنف")}
                    </button>
                  </>
                ) : (
                  [
                    {
                      icon: Expand,
                      label: tr("عرض بالحجم الكامل"),
                      fn: () => ops.open(file),
                    },
                    { icon: Replace, label: tr("استبدال"), fn: () => void pick() },
                    {
                      icon: RotateCw,
                      label: tr("تدوير 90°"),
                      fn: () =>
                        void ops.run(() =>
                          app.repo.updateFile(file.id, {
                            rotate: (file.rotate ?? 0) + 90,
                          }),
                        ),
                    },
                    {
                      icon: FlipHorizontal,
                      label: tr("قلب أفقي"),
                      fn: () =>
                        void ops.run(() =>
                          app.repo.updateFile(file.id, { flip: !file.flip }),
                        ),
                    },
                    {
                      icon: ArrowLeftRight,
                      label: tr("نقل إلى خانة…"),
                      fn: () => setMoveMenu(true),
                      keep: true,
                    },
                    {
                      icon: Trash2,
                      label: tr("حذف"),
                      danger: true,
                      fn: async () => {
                        if (
                          await confirm({
                            title: tr("حذف الصورة"),
                            text: tr("تُنقل صورة «{0}» إلى سلة Google Drive.", name),
                            ok: tr("حذف"),
                            danger: true,
                          })
                        )
                          await ops.run(
                            () => app.repo.trashFile(file.id),
                            tr("تم الحذف."),
                          );
                      },
                    },
                  ].map((it) => (
                    <button
                      key={it.label}
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start hover:bg-[var(--im-surface-2)]"
                      style={it.danger ? { color: "var(--im-bad)" } : undefined}
                      onClick={() => {
                        if (!it.keep) setMenu(false);
                        void it.fn();
                      }}
                    >
                      <it.icon className="h-4 w-4" />
                      {it.label}
                    </button>
                  ))
                )}
              </div>
            )}
          </>
        ) : pending ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-xl bg-[var(--im-surface-2)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pendingUrl && (
              <img
                src={pendingUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-50"
              />
            )}
            <span className="relative rounded-md bg-black/60 px-2 py-1 text-xs font-semibold text-white">
              {pending.state === "failed"
                ? tr("تعذّر الرفع")
                : tr("جارٍ الرفع {0}%", Math.round(pending.progress * 100))}
            </span>
          </div>
        ) : (
          <button
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl p-3 text-[var(--im-slot)] hover:bg-[var(--im-brand-soft)]"
            onClick={() => void pick()}
            aria-label={tr("إضافة صورة: {0}", name)}
          >
            <SlotArt
              slot={slot}
              className="h-[62%] w-[80%]"
            />
            <span
              className="absolute bottom-2 end-2 flex h-6 w-6 items-center justify-center rounded-full text-base font-bold leading-none"
              style={{
                background: "var(--im-brand)",
                color: "var(--im-on-brand)",
              }}
            >
              +
            </span>
          </button>
        )}
      </div>
      <figcaption className="im-muted mt-1.5 text-center text-xs">
        {name}
      </figcaption>
    </figure>
  );
}

/** A strip of the visit's files outside the slots (drag them up into a slot; drop a slot's photo here to unsort it). */
function Strip({
  files,
  ops,
  title,
  hint,
}: {
  files: StoredFile[];
  ops: Ops;
  title: string;
  hint: string;
}) {
  const [over, setOver] = useState(false);
  return (
    <section
      className={`rounded-xl p-3 ${over ? "im-dropzone" : ""}`}
      style={{ background: "var(--im-surface-2)" }}
      onDragOver={(e) => {
        if (hasOurs(e)) {
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (id) void ops.run(() => ops.app.repo.assignSlot(id, null));
      }}
    >
      <p className="text-sm font-bold">
        {title} <span className="im-muted font-normal">({files.length})</span>
      </p>
      <p className="im-muted mb-2 text-xs">{hint}</p>
      <div className="im-scroll flex gap-2 overflow-x-auto pb-1">
        {files.length === 0 && (
          <p className="im-muted py-3 text-xs">{tr("لا يوجد.")}</p>
        )}
        {files.map((f) => (
          <StripItem key={f.id} f={f} ops={ops} />
        ))}
      </div>
    </section>
  );
}
function StripItem({ f, ops }: { f: StoredFile; ops: Ops }) {
  const thumb = useThumb(ops.app.repo, f);
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, f.id)}
      onClick={() => ops.open(f)}
      className="h-20 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-[var(--im-surface-2)]"
      title={f.fileName}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumb}
          alt={f.fileName}
          draggable={false}
          className="h-full w-full object-cover"
          style={{ transform: transformOf(f) }}
        />
      ) : (
        <FileQuestion className="im-muted mx-auto h-6 w-6" />
      )}
    </button>
  );
}

/** The visit area: files dropped anywhere on it (not on a slot) are sorted automatically. */
export function VisitDropZone({
  ctx,
  app,
  children,
  only,
}: {
  ctx: PatientContext;
  app: AppContext;
  children: ReactNode | ((drop: (files: File[]) => Promise<void>) => ReactNode);
  only?: "photo" | "xray";
}) {
  const [over, setOver] = useState(false);
  const [review, setReview] = useState<Sorted[] | null>(null);
  const toast = useToast();
  const drop = async (files: File[]) => {
    if (!files.length) return;
    try {
      setReview(await uploadBatch(files, ctx, app, only));
    } catch {
      toast(tr("تعذّرت قراءة الملفات."), "error");
    }
  };
  return (
    <div
      className={`relative rounded-2xl ${over ? "im-dropzone" : ""}`}
      onDragOver={(e) => {
        if (hasFiles(e)) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void drop([...e.dataTransfer.files]);
      }}
    >
      {over && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl">
          <span className="im-card px-4 py-2 font-bold shadow-lg">
            {tr("أفلت الملفات هنا: تُفرز تلقائياً في الخانات")}
          </span>
        </div>
      )}
      {review && <ReviewStrip items={review} onClose={() => setReview(null)} />}
      {typeof children === "function" ? children(drop) : children}
    </div>
  );
}

function ReviewStrip({
  items,
  onClose,
}: {
  items: Sorted[];
  onClose: () => void;
}) {
  return (
    <section
      className="im-card mb-3 p-3"
      style={{ borderColor: "var(--im-brand-text)" }}
      role="status"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">{tr("تمت الفرزة — راجع وصحح بالسحب")}</p>
        <button
          className="im-icon-btn !h-8 !w-8"
          onClick={onClose}
          aria-label={tr("إغلاق")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="im-scroll mt-2 flex gap-2 overflow-x-auto pb-1">
        {items.map((it, i) => (
          <ReviewItem key={i} it={it} />
        ))}
      </div>
    </section>
  );
}
function ReviewItem({ it }: { it: Sorted }) {
  const url = useObjectUrl(it.thumb);
  return (
    <figure className="w-24 flex-shrink-0 text-center">
      <div className="h-16 overflow-hidden rounded-lg bg-[var(--im-surface-2)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? (
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <FileQuestion className="im-muted mx-auto mt-4 h-6 w-6" />
        )}
      </div>
      <figcaption className="mt-1 truncate text-[11px] font-semibold">
        {it.slot
          ? SLOT_NAMES[it.slot]
          : it.kind === "scan"
            ? tr("مسح ثلاثي الأبعاد")
            : tr("غير مصنف")}
      </figcaption>
    </figure>
  );
}

/** «الخانات»: the 9 photo slots (3×3) and the unsorted photos. */
export function SlotsTab({
  ctx,
  app,
}: {
  ctx: PatientContext;
  app: AppContext;
}) {
  const { ops, box } = useOps(ctx, app);
  const files = visitFiles(ctx);
  const bySlot = (s: SlotId) => files.find((f) => f.slot === s);
  return (
    <VisitDropZone ctx={ctx} app={app}>
      <div className="space-y-3">
        <div className="mx-auto grid max-w-4xl grid-cols-3 gap-2 sm:gap-3">
          {PHOTO_SLOTS.map((s) => (
            <SlotCell key={s.id} slot={s.id} file={bySlot(s.id)} ops={ops} />
          ))}
        </div>
        <Strip
          files={files.filter(
            (f) => f.kind === "photo" && !f.slot && /^image\//.test(f.mime),
          )}
          ops={ops}
          title={tr("صور غير مصنفة")}
          hint={tr("اسحب صورة إلى خانتها، أو اسحب صورة من خانة إلى هنا لإخراجها. أفلت عدة صور على هذه المنطقة لتُفرز تلقائياً.")}
        />
      </div>
      {box}
    </VisitDropZone>
  );
}

/** «الأشعة»: the panoramic (wide) and the lateral ceph (tall), then the visit's other radiographs. */
export function XraysTab({
  ctx,
  app,
}: {
  ctx: PatientContext;
  app: AppContext;
}) {
  const { ops, box } = useOps(ctx, app);
  const files = visitFiles(ctx);
  return (
    <VisitDropZone ctx={ctx} app={app} only="xray">
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <SlotCell
            slot="xr_opg"
            file={files.find((f) => f.slot === "xr_opg")}
            ops={ops}
            wide
          />
          <SlotCell
            slot="xr_ceph"
            file={files.find((f) => f.slot === "xr_ceph")}
            ops={ops}
            tall
          />
        </div>
        <Strip
          files={files.filter((f) => f.kind === "xray" && !f.slot)}
          ops={ops}
          title={tr("أشعة أخرى")}
          hint={tr("اسحب الأشعة من الأسفل إلى البانوراما أو السيفالومتري، وتبقى البقية غير مصنفة.")}
        />
      </div>
      {box}
    </VisitDropZone>
  );
}

const size = (n: number) =>
  n > 1024 * 1024
    ? tr("{0} ميجابايت", (n / 1024 / 1024).toFixed(1))
    : tr("{0} كيلوبايت", Math.max(1, Math.round(n / 1024)));
const KIND_NAMES: Record<StoredFile["kind"], string> = {
  photo: tr("صورة"),
  xray: tr("أشعة"),
  scan: tr("مسح"),
  studyModel: tr("نموذج دراسي"),
  report: tr("تقرير"),
  tracing: tr("تتبع"),
  post: tr("منشور"),
};

/** «الملفات»: everything in the visit, including what isn't in a slot. */
export function FilesTab({
  ctx,
  app,
}: {
  ctx: PatientContext;
  app: AppContext;
}) {
  const { ops, box } = useOps(ctx, app);
  const confirm = useConfirm();
  const files = visitFiles(ctx).filter((f) => f.kind !== "post");
  const pending = app.pending.filter((p) => p.meta.visitId === ctx.visit?.id);
  return (
    <VisitDropZone ctx={ctx} app={app}>
      {(drop) => (
        <>
          <div className="space-y-3">
            <div className="im-card flex flex-wrap items-center justify-between gap-2 p-3">
              <p className="text-sm">
                <b>{files.length}</b> {tr("ملف في هذه الزيارة")}
                {pending.length ? tr(" · {0} بانتظار الرفع", pending.length) : ""}
              </p>
              <button
                className="im-btn im-btn-sm"
                onClick={() =>
                  void pickFiles("image/*,.stl,.ply,.obj", true).then(drop)
                }
              >
                <Upload className="h-4 w-4" />
                {tr("رفع دفعة واحدة")}
              </button>
            </div>
            {files.length === 0 && !pending.length ? (
              <div className="im-card flex flex-col items-center gap-2 px-6 py-12 text-center">
                <ImagePlus className="im-muted h-8 w-8" />
                <p className="font-bold">{tr("لا توجد ملفات في هذه الزيارة")}</p>
                <p className="im-muted text-sm">
                  {tr("اسحب الصور والأشعة وملفات المسح إلى هنا دفعة واحدة، وتُفرز")}
                  {tr("تلقائياً.")}
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {files.map((f) => (
                  <FileCard
                    key={f.id}
                    f={f}
                    ops={ops}
                    onDelete={async () => {
                      if (
                        await confirm({
                          title: tr("حذف الملف"),
                          text: tr("يُنقل «{0}» إلى سلة Google Drive.", f.fileName),
                          ok: tr("حذف"),
                          danger: true,
                        })
                      )
                        await ops.run(
                          () => app.repo.trashFile(f.id),
                          tr("تم الحذف."),
                        );
                    }}
                  />
                ))}
                {pending.map((p) => (
                  <li key={p.id} className="im-card p-2 text-xs">
                    <p className="truncate font-semibold" dir="ltr">
                      {p.meta.name}
                    </p>
                    <p className="im-muted">
                      {p.state === "failed"
                        ? tr("تعذّر الرفع")
                        : tr("جارٍ الرفع {0}%", Math.round(p.progress * 100))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {box}
        </>
      )}
    </VisitDropZone>
  );
}
function FileCard({
  f,
  ops,
  onDelete,
}: {
  f: StoredFile;
  ops: Ops;
  onDelete: () => void;
}) {
  const thumb = useThumb(ops.app.repo, f);
  return (
    <li className="im-card overflow-hidden">
      <button
        className="flex aspect-[4/3] w-full items-center justify-center bg-[var(--im-surface-2)]"
        onClick={() => /^image\//.test(f.mime) && ops.open(f)}
        draggable
        onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, f.id)}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumb}
            alt={f.fileName}
            className="h-full w-full object-cover"
            style={{ transform: transformOf(f) }}
          />
        ) : (
          <span className="im-muted text-xs font-bold uppercase" dir="ltr">
            {f.fileName.split(".").pop()}
          </span>
        )}
      </button>
      <div className="flex items-start gap-1 p-2">
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-xs font-semibold"
            dir="ltr"
            title={f.fileName}
          >
            {f.fileName}
          </p>
          <p className="im-muted text-[11px]">
            {f.slot ? SLOT_NAMES[f.slot] : tr("{0} · غير مصنف", KIND_NAMES[f.kind])} ·{" "}
            {size(f.size)}
          </p>
        </div>
        <button
          className="im-icon-btn !h-8 !w-8"
          onClick={onDelete}
          aria-label={tr("حذف {0}", f.fileName)}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}
