"use client";
// Thumbnails: kept in IndexedDB; else Drive's own preview; else the full image, made small here.

import { useEffect, useState } from "react";
import { imagingDb } from "@/lib/imaging/client/db";
import { decode, resized } from "@/lib/imaging/client/images";
import type { Repo } from "@/lib/imaging/client/repo";
import type { StoredFile } from "@/lib/imaging/types";

const inflight = new Map<string, Promise<Blob | null>>();
let active = 0;
const waiters: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 3) await new Promise<void>((r) => waiters.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A photo's thumbnail: the browser's copy, else Drive's preview, else the full image made small here.
 * Drive makes its preview a few seconds after an upload, so a miss is tried once more; a failure is
 * not remembered (the next view tries again).
 */
export function thumbBlob(repo: Repo, f: StoredFile): Promise<Blob | null> {
  if (!/^image\//.test(f.mime)) return Promise.resolve(null);
  let p = inflight.get(f.id);
  if (!p) {
    p = (async () => {
      const cached = await imagingDb().thumbs.get(f.id).catch(() => undefined);
      if (cached) return cached.blob;
      return slot(async () => {
        let blob = await repo.driveThumb(f).catch(() => null);
        if (!blob) {
          try {
            const bmp = await decode(await repo.fileBlob(f));
            blob = await resized(bmp);
            bmp.close();
          } catch {
            // Not an image the browser can open (e.g. HEIC): Drive's preview may come a bit later.
            await wait(6000);
            blob = await repo.driveThumb(f).catch(() => null);
          }
        }
        if (blob) await imagingDb().thumbs.put({ id: f.id, blob, at: Date.now() }).catch(() => undefined);
        return blob;
      });
    })().catch(() => null);
    void p.then((b) => b || inflight.delete(f.id));
    inflight.set(f.id, p);
  }
  return p;
}

/** An object URL for a blob, revoked when no longer shown. */
export function useObjectUrl(blob: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function useThumb(repo: Repo, f: StoredFile | undefined): string | undefined {
  return useThumbState(repo, f).url;
}

/** The thumbnail, and whether there is none to show (then a file tile is shown instead). */
export function useThumbState(repo: Repo, f: StoredFile | undefined): { url?: string; failed: boolean } {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setBlob(null);
    setFailed(false);
    if (f)
      void thumbBlob(repo, f).then((b) => {
        if (!alive) return;
        setBlob(b);
        setFailed(!b);
      });
    return () => {
      alive = false;
    };
  }, [repo, f]);
  return { url: useObjectUrl(blob), failed };
}

const fullCache = new Map<string, Blob>();
/** The full image (a few kept in memory for the lightbox). */
export async function fullBlob(repo: Repo, f: StoredFile, onProgress?: (p: number) => void): Promise<Blob> {
  const hit = fullCache.get(f.id);
  if (hit) return hit;
  const b = await repo.fileBlob(f, onProgress);
  fullCache.set(f.id, b);
  if (fullCache.size > 12) fullCache.delete(fullCache.keys().next().value as string);
  return b;
}
