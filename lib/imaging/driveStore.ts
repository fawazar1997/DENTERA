// Dentera Imaging on Google Drive (server side). The folder chosen in the control panel holds:
//   المرضى/{fileNo} - {name}/patient.json
//   المرضى/{fileNo} - {name}/{YYYY-MM-DD} - {visit type}/visit.json + صور/ أشعة/ غير مصنف/ مسح/ نماذج دراسية/ تحليل/ تقارير/
//   المرضى/{fileNo} - {name}/منشورات/
// Every item carries private labels (Drive appProperties: kind, patientId, visitId, slot…), and the
// site finds things by them, never by names: renaming in Drive by hand doesn't break anything.

import { driveApi, driveFetch, DriveError, startUpload } from "../googleDrive";
import type { DoctorRef, ImagingSettings, PatientScope } from "./access";
import { doctorKey, inScope, saveImagingSettings } from "./access";
import {
  DEFAULT_CASE_TYPES,
  PHOTO_SLOTS,
  VISIT_FOLDERS,
  VISIT_TYPE_NAMES,
  XRAY_SLOTS,
  type CephRecord,
  type FileKind,
  type Jaw,
  type Patient,
  type Post,
  type SlotId,
  type StoredFile,
  type Visit,
} from "./types";

const FOLDER = "application/vnd.google-apps.folder";
const APP = "dentera-imaging";
const ALL = "supportsAllDrives=true&includeItemsFromAllDrives=true";

export class ConflictError extends Error {
  constructor() {
    super("conflict");
  }
}
export class InputError extends Error {}

type Props = Record<string, string>;
type DriveItem = { id: string; name: string; mimeType?: string; size?: string; createdTime?: string; modifiedTime?: string; version?: string; parents?: string[]; appProperties?: Props; trashed?: boolean };
const ITEM_FIELDS = "id,name,mimeType,size,createdTime,modifiedTime,version,parents,appProperties,trashed";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await driveApi(path, init);
  if (!r.ok) throw new DriveError(`drive ${init?.method ?? "GET"} ${r.status}`, r.status);
  return (r.status === 204 ? undefined : await r.json()) as T;
}

/** Cuts a text to at most `max` bytes of UTF-8 (Drive's limit on a label is 124 bytes with its key). */
export function bytesCut(s: string, max: number): string {
  let out = "";
  let n = 0;
  for (const ch of s) {
    const b = Buffer.byteLength(ch);
    if (n + b > max) break;
    out += ch;
    n += b;
  }
  return out;
}
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const clean = (p: Record<string, string | number | boolean | undefined | null>): Props => {
  const out: Props = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") out[k] = bytesCut(String(v), 120 - k.length);
  return out;
};
/** Labels set to null are removed from the item. */
const patchProps = (p: Record<string, string | number | boolean | undefined | null>) => {
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(p)) out[k] = v === undefined || v === null || v === "" ? null : bytesCut(String(v), 120 - k.length);
  return out;
};

async function list(props: Props): Promise<DriveItem[]> {
  const q = [...Object.entries(props).map(([k, v]) => `appProperties has { key='${esc(k)}' and value='${esc(v)}' }`), "trashed=false"].join(" and ");
  const out: DriveItem[] = [];
  let pageToken = "";
  do {
    const r = await call<{ files: DriveItem[]; nextPageToken?: string }>(
      `/drive/v3/files?${ALL}&corpora=allDrives&pageSize=1000&q=${encodeURIComponent(q)}&fields=${encodeURIComponent(`nextPageToken,files(${ITEM_FIELDS})`)}${pageToken ? `&pageToken=${pageToken}` : ""}`
    );
    out.push(...r.files);
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

async function getItem(id: string): Promise<DriveItem | null> {
  if (!/^[\w-]{10,200}$/.test(id)) return null;
  const r = await driveApi(`/drive/v3/files/${id}?supportsAllDrives=true&fields=${ITEM_FIELDS}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new DriveError("get", r.status);
  return (await r.json()) as DriveItem;
}

async function createFolder(name: string, parent: string, props: Props): Promise<string> {
  const r = await call<{ id: string }>(`/drive/v3/files?supportsAllDrives=true&fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ name, parents: [parent], mimeType: FOLDER, appProperties: props }),
  });
  return r.id;
}

function multipart(meta: unknown, body: string, type = "application/json"): { body: string; type: string } {
  const b = `dentera${Math.random().toString(36).slice(2)}`;
  return {
    type: `multipart/related; boundary=${b}`,
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}; charset=UTF-8\r\n\r\n${body}\r\n--${b}--`,
  };
}

async function createJson(name: string, parent: string, props: Props, data: unknown): Promise<DriveItem> {
  const m = multipart({ name, parents: [parent], mimeType: "application/json", appProperties: props }, JSON.stringify(data, null, 2));
  return call<DriveItem>(`/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=${ITEM_FIELDS}`, {
    method: "POST",
    headers: { "Content-Type": m.type },
    body: m.body,
  });
}

async function updateJson(id: string, data: unknown, props?: Record<string, string | null>): Promise<DriveItem> {
  const m = multipart(props ? { appProperties: props } : {}, JSON.stringify(data, null, 2));
  return call<DriveItem>(`/upload/drive/v3/files/${id}?uploadType=multipart&supportsAllDrives=true&fields=${ITEM_FIELDS}`, {
    method: "PATCH",
    headers: { "Content-Type": m.type },
    body: m.body,
  });
}

async function readJson<T>(id: string): Promise<T> {
  return call<T>(`/drive/v3/files/${id}?alt=media&supportsAllDrives=true`);
}

async function patchItem(id: string, meta: Record<string, unknown>, move?: { add: string; remove: string }): Promise<DriveItem> {
  const extra = move ? `&addParents=${move.add}&removeParents=${move.remove}` : "";
  return call<DriveItem>(`/drive/v3/files/${id}?supportsAllDrives=true&fields=${ITEM_FIELDS}${extra}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(meta),
  });
}

/** Moves an item to Drive's trash (recoverable for 30 days). */
async function trash(id: string) {
  await patchItem(id, { trashed: true });
}

/** A file name without characters Drive or computers dislike. */
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

// --- The store ---

export class ImagingStore {
  private folders = new Map<string, string>();
  private allowed = new Map<string, boolean>();
  /**
   * `scope`: whose patients this person may see (all, or their doctors'); `doctors`: whom they may
   * file a patient under. Tests and maintenance use the defaults (everything).
   */
  constructor(
    private settings: ImagingSettings,
    private by: string,
    private scope: PatientScope = { all: true },
    private doctors?: DoctorRef[]
  ) {}

  /** Throws «not found» for a patient outside this person's scope (as if it didn't exist). */
  async assertPatient(patientId: string): Promise<void> {
    if (this.scope.all) return;
    let ok = this.allowed.get(patientId);
    if (ok === undefined) {
      const f = (await list(this.base({ kind: "patient", patientId })))[0];
      ok = Boolean(f) && inScope(this.scope, this.fromPatientItem(f));
      this.allowed.set(patientId, ok);
    }
    if (!ok) throw new InputError("not-found");
  }

  /** The doctor a patient is saved under: one this person may use; the name always follows the id. */
  private withDoctor(p: Patient): Patient {
    const list = this.doctors;
    if (!list) return p;
    const pick = list.find((d) => d.id === p.doctorId) ?? list.find((d) => !p.doctorId && [d.name, d.nameEn].some((n) => n && doctorKey(n) === doctorKey(p.doctor)));
    if (pick) return { ...p, doctorId: pick.id, doctor: pick.name };
    if (this.scope.all) return { ...p, doctorId: undefined }; // a manager may keep a name with no account (imports)
    if (list.length === 1) return { ...p, doctorId: list[0].id, doctor: list[0].name };
    throw new InputError("doctor");
  }

  private get root(): string {
    if (!this.settings.rootFolderId) throw new InputError("no-folder");
    return this.settings.rootFolderId;
  }
  private base(extra: Record<string, string | number | boolean | undefined | null>): Props {
    return clean({ app: APP, root: this.root, ...extra });
  }

  /** «المرضى» in the chosen folder (made once). */
  async patientsFolder(): Promise<string> {
    if (this.settings.patientsFolderId) return this.settings.patientsFolderId;
    const found = (await list(this.base({ kind: "patientsRoot" })))[0];
    const id = found?.id ?? (await createFolder("المرضى", this.root, this.base({ kind: "patientsRoot" })));
    this.settings.patientsFolderId = id;
    await saveImagingSettings(this.settings);
    return id;
  }

  // Case types (kept in the settings)

  caseTypes(): string[] {
    return this.settings.caseTypes ?? DEFAULT_CASE_TYPES;
  }
  async saveCaseTypes(list: string[]): Promise<string[]> {
    this.settings.caseTypes = [...new Set(list.map((t) => t.trim().slice(0, 60)).filter(Boolean))].slice(0, 40);
    await saveImagingSettings(this.settings);
    return this.settings.caseTypes;
  }

  // Patients

  private patientProps(p: Patient) {
    return { kind: "patient", patientId: p.id, fileNo: p.fileNo, n: p.name, d: p.doctor, di: p.doctorId, b: p.branch, s: p.status, ss: p.statusSince, g: p.gender, ct: p.caseType, ua: p.updatedAt, ca: p.createdAt };
  }
  private fromPatientItem(f: DriveItem): Patient {
    const a = f.appProperties ?? {};
    return {
      id: a.patientId,
      fileNo: a.fileNo,
      name: a.n ?? "",
      doctor: a.d ?? "",
      doctorId: a.di || undefined,
      branch: (a.b as Patient["branch"]) ?? "abha",
      status: (a.s as Patient["status"]) ?? "registration",
      statusSince: a.ss ?? "",
      gender: (a.g as Patient["gender"]) || undefined,
      caseType: a.ct || undefined,
      createdAt: a.ca ?? f.createdTime ?? "",
      updatedAt: a.ua ?? f.modifiedTime ?? "",
      version: f.version,
    };
  }

  async listPatients(): Promise<Patient[]> {
    return (await list(this.base({ kind: "patient" })))
      .map((f) => this.fromPatientItem(f))
      .filter((p) => inScope(this.scope, p))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private async patientItem(id: string): Promise<DriveItem> {
    const f = (await list(this.base({ kind: "patient", patientId: id })))[0];
    if (!f) throw new InputError("not-found");
    return f;
  }
  private async patientFolder(id: string): Promise<DriveItem> {
    const f = (await list(this.base({ kind: "patientFolder", patientId: id })))[0];
    if (!f) throw new InputError("not-found");
    return f;
  }

  async getPatient(id: string): Promise<Patient> {
    await this.assertPatient(id);
    const f = await this.patientItem(id);
    const data = await readJson<Patient>(f.id);
    return { ...data, version: f.version };
  }

  private async fileNoTaken(fileNo: string, except?: string) {
    return (await list(this.base({ kind: "patient", fileNo }))).some((f) => f.appProperties?.patientId !== except);
  }

  async createPatient(input: Patient): Promise<Patient> {
    if (!input.fileNo.trim() || !input.name.trim()) throw new InputError("fields");
    if (await this.fileNoTaken(input.fileNo)) throw new InputError("file-no-taken");
    const now = new Date().toISOString();
    const p: Patient = { ...this.withDoctor(input), createdAt: now, updatedAt: now, createdBy: this.by, updatedBy: this.by };
    delete p.version;
    const folder = await createFolder(safeName(`${p.fileNo} - ${p.name}`), await this.patientsFolder(), this.base({ kind: "patientFolder", patientId: p.id, fileNo: p.fileNo }));
    const f = await createJson("patient.json", folder, this.base(this.patientProps(p)), p);
    return { ...p, version: f.version };
  }

  async updatePatient(input: Patient): Promise<Patient> {
    await this.assertPatient(input.id);
    input = this.withDoctor(input);
    const f = await this.patientItem(input.id);
    if (input.version && f.version !== input.version) throw new ConflictError();
    const old = await readJson<Patient>(f.id);
    if (input.fileNo !== old.fileNo && (await this.fileNoTaken(input.fileNo, input.id))) throw new InputError("file-no-taken");
    const p: Patient = {
      ...old,
      ...input,
      statusSince: input.status !== old.status ? new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10) : input.statusSince || old.statusSince,
      createdAt: old.createdAt,
      createdBy: old.createdBy,
      updatedAt: new Date().toISOString(),
      updatedBy: this.by,
    };
    delete p.version;
    if (!input.doctorId) delete p.doctorId;
    const saved = await updateJson(f.id, p, patchProps(this.patientProps(p)));
    this.allowed.delete(p.id);
    if (p.fileNo !== old.fileNo || p.name !== old.name) {
      const folder = await this.patientFolder(p.id);
      await patchItem(folder.id, { name: safeName(`${p.fileNo} - ${p.name}`), appProperties: { fileNo: p.fileNo } });
    }
    return { ...p, version: saved.version };
  }

  /** Touches the patient's «last updated» (a visit or file changed), for the list order. */
  private async touch(patientId: string) {
    try {
      const f = await this.patientItem(patientId);
      await patchItem(f.id, { appProperties: { ua: new Date().toISOString() } });
    } catch {
      // Not essential.
    }
  }

  async deletePatient(id: string, fileNo: string) {
    await this.assertPatient(id);
    const p = await this.patientItem(id);
    if (p.appProperties?.fileNo !== fileNo) throw new InputError("confirm");
    await trash((await this.patientFolder(id)).id);
    // The folder's contents go to the trash with it; the labels search skips them.
  }

  // Visits

  private visitProps(v: Visit) {
    return { kind: "visit", patientId: v.patientId, visitId: v.id, date: v.date, type: v.type, label: v.label, ca: v.createdAt };
  }
  private visitFolderName = (v: Visit) => safeName(`${v.date} - ${VISIT_TYPE_NAMES[v.type]}`);

  async listVisits(patientId: string): Promise<Visit[]> {
    return (await list(this.base({ kind: "visit", patientId })))
      .map((f) => {
        const a = f.appProperties ?? {};
        return { id: a.visitId, patientId, date: a.date, type: a.type as Visit["type"], label: a.label ?? "", createdAt: a.ca ?? f.createdTime ?? "", version: f.version };
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  }

  async getVisit(patientId: string, visitId: string): Promise<Visit> {
    const f = (await list(this.base({ kind: "visit", patientId, visitId })))[0];
    if (!f) throw new InputError("not-found");
    return { ...(await readJson<Visit>(f.id)), version: f.version };
  }

  async createVisit(input: Visit): Promise<Visit> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !input.label.trim()) throw new InputError("fields");
    const v: Visit = { ...input, createdAt: new Date().toISOString(), createdBy: this.by, updatedBy: this.by };
    delete v.version;
    const pf = await this.patientFolder(v.patientId);
    const folder = await createFolder(this.visitFolderName(v), pf.id, this.base({ kind: "visitFolder", patientId: v.patientId, visitId: v.id }));
    const f = await createJson("visit.json", folder, this.base(this.visitProps(v)), v);
    await this.touch(v.patientId);
    return { ...v, version: f.version };
  }

  async updateVisit(input: Visit): Promise<Visit> {
    const f = (await list(this.base({ kind: "visit", patientId: input.patientId, visitId: input.id })))[0];
    if (!f) throw new InputError("not-found");
    if (input.version && f.version !== input.version) throw new ConflictError();
    const old = await readJson<Visit>(f.id);
    const v: Visit = { ...old, ...input, createdAt: old.createdAt, createdBy: old.createdBy, updatedBy: this.by };
    delete v.version;
    const saved = await updateJson(f.id, v, patchProps(this.visitProps(v)));
    if (v.date !== old.date || v.type !== old.type) {
      const folder = (await list(this.base({ kind: "visitFolder", visitId: v.id })))[0];
      if (folder) await patchItem(folder.id, { name: this.visitFolderName(v) });
    }
    await this.touch(v.patientId);
    return { ...v, version: saved.version };
  }

  async deleteVisit(patientId: string, visitId: string) {
    const folder = (await list(this.base({ kind: "visitFolder", patientId, visitId })))[0];
    if (!folder) throw new InputError("not-found");
    await trash(folder.id);
    await this.touch(patientId);
  }

  // Folders inside a visit (made when first needed)

  private async visitSub(patientId: string, visitId: string, sub: keyof typeof VISIT_FOLDERS): Promise<string> {
    const k = `${visitId}|${sub}`;
    const known = this.folders.get(k);
    if (known) return known;
    let id = (await list(this.base({ kind: "visitSub", visitId, sub })))[0]?.id;
    if (!id) {
      const vf = (await list(this.base({ kind: "visitFolder", patientId, visitId })))[0];
      if (!vf) throw new InputError("not-found");
      id = await createFolder(VISIT_FOLDERS[sub], vf.id, this.base({ kind: "visitSub", patientId, visitId, sub }));
    }
    this.folders.set(k, id);
    return id;
  }
  private async postsFolder(patientId: string): Promise<string> {
    let id = (await list(this.base({ kind: "postsFolder", patientId })))[0]?.id;
    if (!id) id = await createFolder("منشورات", (await this.patientFolder(patientId)).id, this.base({ kind: "postsFolder", patientId }));
    return id;
  }

  // Files

  private fromFileItem(f: DriveItem): StoredFile {
    const a = f.appProperties ?? {};
    return {
      id: f.id,
      patientId: a.patientId,
      visitId: a.visitId,
      kind: a.fk as FileKind,
      slot: (a.slot as SlotId) || null,
      jaw: (a.jaw as Jaw) || undefined,
      compressed: a.ob ? { codec: "draco", originalBytes: Number(a.ob), storedBytes: Number(a.sb ?? f.size ?? 0) } : undefined,
      original: a.orig === "1" || undefined,
      triangles: a.tri ? Number(a.tri) : undefined,
      watertight: a.wt === "1" || undefined,
      fileName: a.on || f.name,
      mime: f.mimeType ?? "application/octet-stream",
      size: Number(f.size ?? 0),
      width: a.w ? Number(a.w) : undefined,
      height: a.h ? Number(a.h) : undefined,
      rotate: (Number(a.rot) || 0) as StoredFile["rotate"],
      flip: a.flip === "1",
      createdAt: f.createdTime ?? "",
      createdBy: a.by,
    };
  }

  async listFiles(patientId: string): Promise<StoredFile[]> {
    return (await list(this.base({ kind: "file", patientId }))).map((f) => this.fromFileItem(f)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** A file of this system (null: not found or not one of ours). */
  async getFile(id: string): Promise<StoredFile | null> {
    const f = await getItem(id);
    if (!f || f.trashed || f.appProperties?.app !== APP || f.appProperties?.root !== this.root) return null;
    const file = this.fromFileItem(f);
    try {
      await this.assertPatient(file.patientId);
    } catch {
      return null;
    }
    return file;
  }

  private where(kind: FileKind, slot: SlotId | null | undefined): keyof typeof VISIT_FOLDERS {
    if (kind === "photo") return slot ? "photo" : "unsorted";
    if (kind === "xray") return "xray";
    if (kind === "scan") return "scan";
    if (kind === "studyModel") return "studyModel";
    if (kind === "report") return "report";
    return "analysis";
  }
  private nameFor(kind: FileKind, slot: SlotId | null | undefined, original: string): string {
    const ext = (original.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "").toLowerCase();
    const s = [...PHOTO_SLOTS, ...XRAY_SLOTS].find((x) => x.id === slot);
    return s ? `${s.file}${ext}` : safeName(original) || `file${ext}`;
  }

  /** Starts an upload into the right folder; the browser then sends the bytes straight to Google. */
  async startFileUpload(input: {
    patientId: string;
    visitId: string;
    kind: FileKind;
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
    origin?: string;
  }): Promise<string> {
    if (input.size > 200 * 1024 * 1024) throw new InputError("too-big");
    const slot = input.kind === "photo" || input.kind === "xray" ? input.slot ?? null : null;
    // A slot holds one file: the one already there goes back to unsorted.
    if (slot) for (const f of (await this.listFiles(input.patientId)).filter((f) => f.visitId === input.visitId && f.slot === slot)) await this.setSlot(f, null);
    const folder = input.kind === "post" ? await this.postsFolder(input.patientId) : await this.visitSub(input.patientId, input.visitId, this.where(input.kind, slot));
    const url = await startUpload({
      folderId: folder,
      name: this.nameFor(input.kind, slot, input.name),
      mimeType: input.mime,
      size: input.size,
      origin: input.origin,
      appProperties: this.base({
        kind: "file",
        patientId: input.patientId,
        visitId: input.visitId,
        fk: input.kind,
        slot,
        jaw: input.jaw,
        on: input.name,
        w: input.width,
        h: input.height,
        ob: input.originalBytes,
        sb: input.originalBytes ? input.size : undefined,
        orig: input.original ? "1" : undefined,
        tri: input.triangles,
        wt: input.watertight ? "1" : undefined,
        by: this.by,
      }),
    });
    await this.touch(input.patientId);
    return url;
  }

  private async setSlot(f: StoredFile, slot: SlotId | null) {
    const kind: FileKind = slot ? (slot.startsWith("xr_") ? "xray" : "photo") : f.kind;
    const fromFolder = await this.visitSub(f.patientId, f.visitId, this.where(f.kind, f.slot));
    const toFolder = await this.visitSub(f.patientId, f.visitId, this.where(kind, slot));
    await patchItem(
      f.id,
      { name: this.nameFor(kind, slot, f.fileName), appProperties: patchProps({ slot, fk: kind }) },
      fromFolder !== toFolder ? { add: toFolder, remove: fromFolder } : undefined
    );
  }

  /** Puts a file in a slot (or back to unsorted); a file already in that slot swaps places with it. */
  async assignSlot(fileId: string, slot: SlotId | null): Promise<StoredFile[]> {
    const f = await this.getFile(fileId);
    if (!f) throw new InputError("not-found");
    if (slot) {
      const other = (await this.listFiles(f.patientId)).find((x) => x.visitId === f.visitId && x.slot === slot && x.id !== f.id);
      if (other) await this.setSlot(other, f.slot ?? null);
    }
    await this.setSlot(f, slot);
    await this.touch(f.patientId);
    return (await this.listFiles(f.patientId)).filter((x) => x.visitId === f.visitId);
  }

  async updateFile(fileId: string, change: { rotate?: number; flip?: boolean; jaw?: Jaw }): Promise<StoredFile> {
    const f = await this.getFile(fileId);
    if (!f) throw new InputError("not-found");
    const props: Record<string, string | number | null> = {};
    if (change.rotate !== undefined) props.rot = ((((change.rotate / 90) | 0) % 4) + 4) % 4 * 90 || null;
    if (change.flip !== undefined) props.flip = change.flip ? "1" : null;
    if (change.jaw !== undefined) props.jaw = change.jaw;
    const saved = await patchItem(fileId, { appProperties: patchProps(props) });
    return this.fromFileItem(saved);
  }

  async trashFile(fileId: string) {
    const f = await this.getFile(fileId);
    if (!f) throw new InputError("not-found");
    await trash(fileId);
    await this.touch(f.patientId);
  }

  // Ceph analysis

  async getCeph(patientId: string, visitId: string): Promise<CephRecord | null> {
    const f = (await list(this.base({ kind: "ceph", patientId, visitId })))[0];
    return f ? { ...(await readJson<CephRecord>(f.id)), version: f.version } : null;
  }

  async saveCeph(input: CephRecord): Promise<CephRecord> {
    const r: CephRecord = { ...input, updatedAt: new Date().toISOString(), updatedBy: this.by };
    delete r.version;
    const f = (await list(this.base({ kind: "ceph", patientId: input.patientId, visitId: input.visitId })))[0];
    if (f) {
      if (input.version && f.version !== input.version) throw new ConflictError();
      const saved = await updateJson(f.id, r);
      return { ...r, version: saved.version };
    }
    const folder = await this.visitSub(input.patientId, input.visitId, "analysis");
    const saved = await createJson("ceph.json", folder, this.base({ kind: "ceph", patientId: input.patientId, visitId: input.visitId }), r);
    await this.touch(input.patientId);
    return { ...r, version: saved.version };
  }

  // Posts (before/after)

  async listPosts(patientId: string): Promise<Post[]> {
    const items = await list(this.base({ kind: "post", patientId }));
    return (await Promise.all(items.map(async (f) => ({ ...(await readJson<Post>(f.id)), version: f.version })))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async savePost(input: Post): Promise<Post> {
    const now = new Date().toISOString();
    const f = (await list(this.base({ kind: "post", patientId: input.patientId, postId: input.id })))[0];
    if (f) {
      if (input.version && f.version !== input.version) throw new ConflictError();
      const old = await readJson<Post>(f.id);
      const p: Post = { ...old, ...input, createdAt: old.createdAt, updatedAt: now };
      delete p.version;
      const saved = await updateJson(f.id, p);
      return { ...p, version: saved.version };
    }
    const p: Post = { ...input, createdAt: now, updatedAt: now, createdBy: this.by };
    delete p.version;
    const saved = await createJson(`post-${now.slice(0, 10)}-${p.id}.json`, await this.postsFolder(input.patientId), this.base({ kind: "post", patientId: p.patientId, postId: p.id }), p);
    return { ...p, version: saved.version };
  }

  async deletePost(patientId: string, postId: string) {
    const f = (await list(this.base({ kind: "post", patientId, postId })))[0];
    if (f) await trash(f.id);
  }
}

/** Streams a file's bytes (optionally a byte range) from Drive. */
export async function fileBytes(id: string, range?: string | null): Promise<Response> {
  return driveApi(`/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: range ? { Range: range } : {} });
}

/** Drive's own small preview of an image (null: none). */
export async function fileThumbnail(id: string): Promise<Response | null> {
  const item = await call<{ thumbnailLink?: string }>(`/drive/v3/files/${id}?supportsAllDrives=true&fields=thumbnailLink`);
  if (!item.thumbnailLink) return null;
  const res = await driveFetch(item.thumbnailLink.replace(/=s\d+$/, "=s480")).catch(() => null);
  return res?.ok ? res : null;
}
