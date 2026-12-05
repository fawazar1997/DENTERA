"use client";
// The upload queue: every file waits in IndexedDB until it is in Drive. Sent in parts to Google's
// resumable session, so a lost connection or a reload resumes where it stopped; while offline the
// files wait («بانتظار الرفع (n)») and go when the connection is back.

import type { StoredFile } from "../types";
import { imagingDb, type QueuedUpload } from "./db";
import { RepoError, type NewFile, type Repo } from "./repo";

export type PendingItem = { id: string; meta: QueuedUpload["meta"]; thumb?: Blob; progress: number; state: QueuedUpload["state"] };
export type QueueState = { waiting: number; sending?: { name: string; progress: number }; failed: number; items: PendingItem[] };
type Listener = (s: QueueState) => void;
type DoneListener = (file: StoredFile, item: QueuedUpload) => void;

export class UploadQueue {
  private listeners = new Set<Listener>();
  private doneListeners = new Set<DoneListener>();
  private running = false;
  private current?: { id: string; name: string; progress: number };
  private db = imagingDb();

  constructor(private repo: Repo, private key: string) {
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => void this.run());
      void this.db.uploads.where("key").equals(key).modify({ state: "waiting" }).then(() => this.run());
    }
  }

  onChange(l: Listener) {
    this.listeners.add(l);
    void this.emit();
    return () => void this.listeners.delete(l);
  }
  onDone(l: DoneListener) {
    this.doneListeners.add(l);
    return () => void this.doneListeners.delete(l);
  }

  private async emit() {
    const items = await this.db.uploads.where("key").equals(this.key).toArray();
    const s: QueueState = {
      waiting: items.filter((i) => i.state !== "failed").length,
      failed: items.filter((i) => i.state === "failed").length,
      sending: this.current,
      items: items.map((i) => ({ id: i.id, meta: i.meta, thumb: i.thumb, state: i.state, progress: this.current?.id === i.id ? this.current.progress : i.blob.size ? i.sent / i.blob.size : 0 })),
    };
    this.listeners.forEach((l) => l(s));
  }

  /** Adds files (with their details) and starts sending. */
  async add(files: { meta: NewFile; blob: Blob; thumb?: Blob }[]) {
    const now = Date.now();
    await this.db.uploads.bulkPut(files.map((f, i) => ({ id: crypto.randomUUID(), key: this.key, meta: f.meta, blob: f.blob, thumb: f.thumb, sent: 0, state: "waiting" as const, addedAt: now + i })));
    await this.emit();
    void this.run();
  }

  async retryFailed() {
    await this.db.uploads.where("key").equals(this.key).modify({ state: "waiting", error: undefined });
    void this.run();
  }
  async discardFailed() {
    const ids = (await this.db.uploads.where("key").equals(this.key).toArray()).filter((i) => i.state === "failed").map((i) => i.id);
    await this.db.uploads.bulkDelete(ids);
    await this.emit();
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        if (typeof navigator !== "undefined" && !navigator.onLine && this.repo.kind === "api") break;
        const item = (await this.db.uploads.where("key").equals(this.key).sortBy("addedAt")).find((i) => i.state === "waiting");
        if (!item) break;
        if (!(await this.send(item))) break;
      }
    } finally {
      this.running = false;
      this.current = undefined;
      await this.emit();
    }
  }

  /** False: the connection is gone (the rest waits for it). */
  private async send(item: QueuedUpload): Promise<boolean> {
    this.current = { id: item.id, name: item.meta.name, progress: 0 };
    await this.db.uploads.update(item.id, { state: "sending" });
    await this.emit();
    try {
      let url = item.sessionUrl;
      if (!url) {
        url = await this.repo.startUpload(item.meta);
        await this.db.uploads.update(item.id, { sessionUrl: url });
      }
      let last = 0;
      const file = await this.repo.sendBytes(
        url,
        item.blob,
        item.sent,
        (sent) => {
          this.current = { id: item.id, name: item.meta.name, progress: item.blob.size ? sent / item.blob.size : 1 };
          if (sent - last > 256 * 1024 || sent === item.blob.size) {
            last = sent;
            void this.db.uploads.update(item.id, { sent });
            void this.emit();
          }
        },
        item.meta
      );
      if (item.thumb) await this.db.thumbs.put({ id: file.id, blob: item.thumb, at: Date.now() });
      await this.db.uploads.delete(item.id);
      this.doneListeners.forEach((l) => l(file, item));
      return true;
    } catch (e) {
      const code = e instanceof RepoError ? e.code : "upload";
      // Offline: wait for the connection. A session Google no longer knows: start a new one.
      if (code === "offline") await this.db.uploads.update(item.id, { state: "waiting" });
      else if (code === "upload-session" || code === "already-done") await this.db.uploads.update(item.id, { sessionUrl: undefined, sent: 0, state: code === "already-done" ? "failed" : "waiting", error: code });
      else await this.db.uploads.update(item.id, { state: "failed", error: code });
      return code !== "offline";
    }
  }
}
