"use client";
// The case record's data access, behind one interface: ApiRepo (production: the site's API →
// Google Drive) and LocalRepo (Dexie: development, tests and sample data).

import { DEFAULT_CASE_TYPES, type CephRecord, type Jaw, type Patient, type Post, type SlotId, type StoredFile, type Visit } from "../types";
import { localImagingDb } from "./db";

export type DoctorRef = { id: string; name: string; nameEn?: string };
/** The signed-in person; `doctors`: whom they may file a patient under (and whose patients they see). */
export type Me = { name: string; nameEn?: string; role: "doctor" | "assistant" | "manager"; doctors: DoctorRef[]; folder: string; ready: boolean; keepOriginalScans: boolean };
export type NewFile = {
  patientId: string;
  visitId: string;
  kind: StoredFile["kind"];
  slot?: SlotId | null;
  jaw?: Jaw;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  originalBytes?: number;
  original?: boolean;
  triangles?: number;
  watertight?: boolean;
};

export interface PatientsRepo {
  caseTypes(): Promise<string[]>;
  saveCaseTypes(list: string[]): Promise<string[]>;
  listPatients(): Promise<Patient[]>;
  getPatient(id: string): Promise<Patient>;
  createPatient(p: Patient): Promise<Patient>;
  updatePatient(p: Patient): Promise<Patient>;
  deletePatient(id: string, fileNo: string): Promise<void>;
}
export interface VisitsRepo {
  listVisits(patientId: string): Promise<Visit[]>;
  getVisit(patientId: string, visitId: string): Promise<Visit>;
  createVisit(v: Visit): Promise<Visit>;
  updateVisit(v: Visit): Promise<Visit>;
  deleteVisit(patientId: string, visitId: string): Promise<void>;
}
export interface FilesRepo {
  listFiles(patientId: string): Promise<StoredFile[]>;
  /** Starts an upload; returns where to send the bytes ("local:" for LocalRepo). */
  startUpload(f: NewFile): Promise<string>;
  /** Sends the bytes (resumable; `from` = bytes already sent); resolves with the stored file. */
  sendBytes(url: string, blob: Blob, from: number, onProgress: (sent: number) => void, meta: NewFile): Promise<StoredFile>;
  fileBlob(f: StoredFile, onProgress?: (p: number) => void): Promise<Blob>;
  driveThumb(f: StoredFile): Promise<Blob | null>;
  assignSlot(fileId: string, slot: SlotId | null): Promise<StoredFile[]>;
  updateFile(fileId: string, change: { rotate?: number; flip?: boolean; jaw?: Jaw }): Promise<StoredFile>;
  trashFile(fileId: string): Promise<void>;
}
export interface CephRepo {
  getCeph(patientId: string, visitId: string): Promise<CephRecord | null>;
  saveCeph(c: CephRecord): Promise<CephRecord>;
}
export interface PostsRepo {
  listPosts(patientId: string): Promise<Post[]>;
  savePost(p: Post): Promise<Post>;
  deletePost(patientId: string, postId: string): Promise<void>;
}
export interface Repo extends PatientsRepo, VisitsRepo, FilesRepo, CephRepo, PostsRepo {
  readonly kind: "api" | "local";
  me(): Promise<Me>;
}

export class RepoError extends Error {
  constructor(readonly code: string, readonly status = 0) {
    super(code);
  }
}

// --- ApiRepo ---

const CHUNK = 8 * 1024 * 1024; // a multiple of 256 KB, as Google asks

export class ApiRepo implements Repo {
  readonly kind = "api" as const;
  constructor(private key: string) {}
  private base = () => `/api/imaging/${this.key}`;

  private async rpc<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${this.base()}/rpc`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, args }) });
    } catch {
      throw new RepoError("offline");
    }
    const data = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: T; error?: string };
    if (!r.ok || !data.ok) throw new RepoError(data.error ?? "server", r.status);
    return data.result as T;
  }

  me = () => this.rpc<Me>("me");
  caseTypes = () => this.rpc<string[]>("caseTypes");
  saveCaseTypes = (list: string[]) => this.rpc<string[]>("saveCaseTypes", { list });
  listPatients = () => this.rpc<Patient[]>("listPatients");
  getPatient = (id: string) => this.rpc<Patient>("getPatient", { id });
  createPatient = (patient: Patient) => this.rpc<Patient>("createPatient", { patient });
  updatePatient = (patient: Patient) => this.rpc<Patient>("updatePatient", { patient });
  deletePatient = async (id: string, fileNo: string) => void (await this.rpc("deletePatient", { id, fileNo }));
  listVisits = (patientId: string) => this.rpc<Visit[]>("listVisits", { patientId });
  getVisit = (patientId: string, visitId: string) => this.rpc<Visit>("getVisit", { patientId, visitId });
  createVisit = (visit: Visit) => this.rpc<Visit>("createVisit", { visit });
  updateVisit = (visit: Visit) => this.rpc<Visit>("updateVisit", { visit });
  deleteVisit = async (patientId: string, visitId: string) => void (await this.rpc("deleteVisit", { patientId, visitId }));
  listFiles = (patientId: string) => this.rpc<StoredFile[]>("listFiles", { patientId });
  startUpload = async (file: NewFile) => (await this.rpc<{ url: string }>("startUpload", { file })).url;
  assignSlot = (id: string, slot: SlotId | null) => this.rpc<StoredFile[]>("assignSlot", { id, slot });
  updateFile = (id: string, change: { rotate?: number; flip?: boolean; jaw?: Jaw }) => this.rpc<StoredFile>("updateFile", { id, change });
  trashFile = async (id: string) => void (await this.rpc("trashFile", { id }));
  getCeph = (patientId: string, visitId: string) => this.rpc<CephRecord | null>("getCeph", { patientId, visitId });
  saveCeph = (ceph: CephRecord) => this.rpc<CephRecord>("saveCeph", { ceph });
  listPosts = (patientId: string) => this.rpc<Post[]>("listPosts", { patientId });
  savePost = (post: Post) => this.rpc<Post>("savePost", { post });
  deletePost = async (patientId: string, postId: string) => void (await this.rpc("deletePost", { patientId, postId }));

  /** How much of an upload Google already has (to resume after a reload). */
  private async sentSoFar(url: string, size: number): Promise<number | "done"> {
    const r = await fetch(url, { method: "PUT", headers: { "Content-Range": `bytes */${size}` } });
    if (r.ok) return "done";
    if (r.status !== 308) throw new RepoError("upload-session", r.status);
    const range = r.headers.get("range");
    return range ? Number(range.split("-")[1]) + 1 : 0;
  }

  async sendBytes(url: string, blob: Blob, from: number, onProgress: (sent: number) => void): Promise<StoredFile> {
    let at = from;
    if (at > 0) {
      const known = await this.sentSoFar(url, blob.size).catch(() => 0);
      if (known === "done") throw new RepoError("already-done");
      at = known;
    }
    for (;;) {
      const end = Math.min(at + CHUNK, blob.size);
      const res = await new Promise<{ status: number; body: string; range: string | null }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        if (blob.size > 0) xhr.setRequestHeader("Content-Range", `bytes ${at}-${end - 1}/${blob.size}`);
        xhr.upload.onprogress = (e) => onProgress(at + e.loaded);
        xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText, range: xhr.getResponseHeader("range") });
        xhr.onerror = () => reject(new RepoError("offline"));
        xhr.send(blob.slice(at, end));
      });
      if (res.status === 308) {
        at = res.range ? Number(res.range.split("-")[1]) + 1 : end;
        onProgress(at);
        continue;
      }
      if (res.status >= 200 && res.status < 300) {
        const id = (JSON.parse(res.body) as { id?: string }).id;
        if (!id) throw new RepoError("upload");
        onProgress(blob.size);
        const file = await this.rpc<StoredFile | null>("getFile", { id });
        if (!file) throw new RepoError("upload");
        return file;
      }
      throw new RepoError("upload", res.status);
    }
  }

  async fileBlob(f: StoredFile, onProgress?: (p: number) => void): Promise<Blob> {
    const parts: Blob[] = [];
    const step = 4 * 1024 * 1024;
    for (let at = 0; at < Math.max(f.size, 1); at += step) {
      const r = await fetch(`${this.base()}/file/${f.id}`, { headers: { Range: `bytes=${at}-${Math.min(at + step, f.size) - 1}` } });
      if (!r.ok) throw new RepoError("download", r.status);
      parts.push(await r.blob());
      onProgress?.(Math.min(1, (at + step) / Math.max(f.size, 1)));
      if (f.size <= step) break;
    }
    return new Blob(parts, { type: f.mime });
  }

  async driveThumb(f: StoredFile): Promise<Blob | null> {
    const r = await fetch(`${this.base()}/file/${f.id}?thumb=1`).catch(() => null);
    return r?.ok ? r.blob() : null;
  }
}

// --- LocalRepo (Dexie) ---

const vnum = (v?: string) => String(Number(v ?? 0) + 1);

export class LocalRepo implements Repo {
  readonly kind = "local" as const;
  private db = localImagingDb();
  constructor(private user = "تجربة") {}
  async me(): Promise<Me> {
    // The local demo works as a manager with two sample doctors.
    return {
      name: this.user,
      role: "manager",
      doctors: [
        { id: "local-doctor-1", name: "د. تجربة", nameEn: "Dr. Tajriba" },
        { id: "local-doctor-2", name: "د. اختبار", nameEn: "Dr. Ikhtibar" },
      ],
      folder: "محلي (تجريبي)",
      ready: true,
      keepOriginalScans: false,
    };
  }
  async caseTypes() {
    try {
      return JSON.parse(localStorage.getItem("im-local-case-types") ?? "null") ?? DEFAULT_CASE_TYPES;
    } catch {
      return DEFAULT_CASE_TYPES;
    }
  }
  async saveCaseTypes(list: string[]) {
    const clean = [...new Set(list.map((t) => t.trim()).filter(Boolean))];
    try {
      localStorage.setItem("im-local-case-types", JSON.stringify(clean));
    } catch {
      // Not kept.
    }
    return clean;
  }
  async listPatients() {
    return (await this.db.patients.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async getPatient(id: string) {
    const p = await this.db.patients.get(id);
    if (!p) throw new RepoError("not-found");
    return p;
  }
  async createPatient(p: Patient) {
    if (!p.fileNo.trim() || !p.name.trim()) throw new RepoError("fields");
    if (await this.db.patients.where("fileNo").equals(p.fileNo).count()) throw new RepoError("file-no-taken");
    const now = new Date().toISOString();
    const saved = { ...p, createdAt: now, updatedAt: now, createdBy: this.user, updatedBy: this.user, version: "1" };
    await this.db.patients.put(saved);
    return saved;
  }
  async updatePatient(p: Patient) {
    const old = await this.getPatient(p.id);
    if (p.version && old.version !== p.version) throw new RepoError("conflict", 409);
    if (p.fileNo !== old.fileNo && (await this.db.patients.where("fileNo").equals(p.fileNo).filter((x) => x.id !== p.id).count())) throw new RepoError("file-no-taken");
    const saved: Patient = {
      ...old,
      ...p,
      statusSince: p.status !== old.status ? new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10) : p.statusSince,
      updatedAt: new Date().toISOString(),
      updatedBy: this.user,
      version: vnum(old.version),
    };
    await this.db.patients.put(saved);
    return saved;
  }
  private async touch(patientId: string) {
    await this.db.patients.update(patientId, { updatedAt: new Date().toISOString() });
  }
  async deletePatient(id: string, fileNo: string) {
    const p = await this.getPatient(id);
    if (p.fileNo !== fileNo) throw new RepoError("confirm");
    const files = await this.db.files.where("patientId").equals(id).primaryKeys();
    await this.db.blobs.bulkDelete(files);
    await this.db.files.bulkDelete(files);
    await this.db.visits.where("patientId").equals(id).delete();
    await this.db.posts.where("patientId").equals(id).delete();
    await this.db.patients.delete(id);
  }
  async listVisits(patientId: string) {
    return (await this.db.visits.where("patientId").equals(patientId).toArray()).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  }
  async getVisit(_p: string, visitId: string) {
    const v = await this.db.visits.get(visitId);
    if (!v) throw new RepoError("not-found");
    return v;
  }
  async createVisit(v: Visit) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !v.label.trim()) throw new RepoError("fields");
    const saved = { ...v, createdAt: new Date().toISOString(), createdBy: this.user, version: "1" };
    await this.db.visits.put(saved);
    await this.touch(v.patientId);
    return saved;
  }
  async updateVisit(v: Visit) {
    const old = await this.getVisit(v.patientId, v.id);
    if (v.version && old.version !== v.version) throw new RepoError("conflict", 409);
    const saved = { ...old, ...v, updatedBy: this.user, version: vnum(old.version) };
    await this.db.visits.put(saved);
    await this.touch(v.patientId);
    return saved;
  }
  async deleteVisit(patientId: string, visitId: string) {
    const files = await this.db.files.where("visitId").equals(visitId).primaryKeys();
    await this.db.blobs.bulkDelete(files);
    await this.db.files.bulkDelete(files);
    await this.db.visits.delete(visitId);
    await this.touch(patientId);
  }
  async listFiles(patientId: string) {
    return (await this.db.files.where("patientId").equals(patientId).toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async startUpload() {
    return "local:";
  }
  async sendBytes(_url: string, blob: Blob, _from: number, onProgress: (sent: number) => void, meta: NewFile) {
    const id = `local-${crypto.randomUUID()}`;
    const slot = meta.kind === "photo" || meta.kind === "xray" ? meta.slot ?? null : null;
    if (slot) for (const f of (await this.db.files.where("visitId").equals(meta.visitId).toArray()).filter((f) => f.slot === slot)) await this.db.files.update(f.id, { slot: null });
    const file: StoredFile = {
      id,
      patientId: meta.patientId,
      visitId: meta.visitId,
      kind: meta.kind,
      slot,
      jaw: meta.jaw,
      compressed: meta.originalBytes ? { codec: "draco", originalBytes: meta.originalBytes, storedBytes: blob.size } : undefined,
      original: meta.original,
      triangles: meta.triangles,
      watertight: meta.watertight,
      fileName: meta.name,
      mime: meta.mime,
      size: blob.size,
      width: meta.width,
      height: meta.height,
      createdAt: new Date().toISOString(),
      createdBy: this.user,
    };
    await this.db.blobs.put({ id, blob });
    await this.db.files.put(file);
    await this.touch(meta.patientId);
    onProgress(blob.size);
    return file;
  }
  async fileBlob(f: StoredFile) {
    const b = await this.db.blobs.get(f.id);
    if (!b) throw new RepoError("not-found");
    return b.blob;
  }
  async driveThumb() {
    return null;
  }
  async assignSlot(fileId: string, slot: SlotId | null) {
    const f = await this.db.files.get(fileId);
    if (!f) throw new RepoError("not-found");
    if (slot) {
      const other = (await this.db.files.where("visitId").equals(f.visitId).toArray()).find((x) => x.slot === slot && x.id !== f.id);
      if (other) await this.db.files.update(other.id, { slot: f.slot ?? null, kind: f.slot ? (f.slot.startsWith("xr_") ? "xray" : "photo") : other.kind });
    }
    await this.db.files.update(fileId, { slot, kind: slot ? (slot.startsWith("xr_") ? "xray" : "photo") : f.kind });
    await this.touch(f.patientId);
    return this.db.files.where("visitId").equals(f.visitId).toArray();
  }
  async updateFile(fileId: string, change: { rotate?: number; flip?: boolean; jaw?: Jaw }) {
    const f = await this.db.files.get(fileId);
    if (!f) throw new RepoError("not-found");
    const next: StoredFile = { ...f, ...(change.rotate !== undefined ? { rotate: ((((change.rotate / 90) | 0) % 4) + 4) % 4 * 90 as StoredFile["rotate"] } : {}), ...(change.flip !== undefined ? { flip: change.flip } : {}), ...(change.jaw ? { jaw: change.jaw } : {}) };
    await this.db.files.put(next);
    return next;
  }
  async trashFile(fileId: string) {
    const f = await this.db.files.get(fileId);
    await this.db.files.delete(fileId);
    await this.db.blobs.delete(fileId);
    if (f) await this.touch(f.patientId);
  }
  async getCeph(_p: string, visitId: string) {
    const c = await this.db.ceph.get(visitId);
    return c ?? null;
  }
  async saveCeph(c: CephRecord) {
    const old = await this.db.ceph.get(c.visitId);
    if (old && c.version && old.version !== c.version) throw new RepoError("conflict", 409);
    const saved = { ...c, key: c.visitId, updatedAt: new Date().toISOString(), updatedBy: this.user, version: vnum(old?.version) };
    await this.db.ceph.put(saved);
    return saved;
  }
  async listPosts(patientId: string) {
    return (await this.db.posts.where("patientId").equals(patientId).toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async savePost(p: Post) {
    const old = await this.db.posts.get(p.id);
    const now = new Date().toISOString();
    const saved = { ...old, ...p, createdAt: old?.createdAt ?? now, updatedAt: now, version: vnum(old?.version) };
    await this.db.posts.put(saved);
    return saved;
  }
  async deletePost(_p: string, postId: string) {
    await this.db.posts.delete(postId);
  }
}
