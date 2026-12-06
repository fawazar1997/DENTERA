import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDrive } from "./fakeDrive";

const drive = { current: new FakeDrive() };
vi.mock("@/lib/googleDrive", () => ({
  DriveError: class DriveError extends Error {
    constructor(m: string, readonly status?: number) {
      super(m);
    }
  },
  driveApi: (path: string, init?: RequestInit) => drive.current.handle(path, init),
  driveFetch: (url: string, init?: RequestInit) => drive.current.handle(url, init),
  startUpload: async (input: { folderId: string; name: string; mimeType: string; size: number; appProperties?: Record<string, string> }) => drive.current.startUpload(input),
}));
vi.mock("@/lib/privateBlob", () => ({ readPrivateFile: async () => null, putPrivateFile: async () => undefined }));

import { ConflictError, ImagingStore, InputError } from "@/lib/imaging/driveStore";
import { doctorsFor, scopeFor, type ImagingSettings, type ImagingUser } from "@/lib/imaging/access";
import type { Patient, Visit } from "@/lib/imaging/types";

const settings = () => ({ rootFolderId: "ROOTFOLDER0001", key: "k", users: [] });
const patient = (over: Partial<Patient> = {}): Patient => ({
  id: crypto.randomUUID(),
  fileNo: "10234",
  name: "سارة أحمد القحطاني",
  doctor: "د. مانع الأحمري",
  branch: "abha",
  status: "registration",
  statusSince: "2026-12-01",
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("ImagingStore on Drive", () => {
  let store: ImagingStore;
  beforeEach(() => {
    drive.current = new FakeDrive();
    store = new ImagingStore(settings(), "د. تجربة");
  });

  it("creates the patient folder and patient.json under «المرضى», labelled", async () => {
    const p = await store.createPatient(patient());
    const list = await store.listPatients();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: p.id, fileNo: "10234", name: "سارة أحمد القحطاني", doctor: "د. مانع الأحمري" });
    const json = [...drive.current.items.values()].find((i) => i.name === "patient.json")!;
    expect(drive.current.pathOf(json.id)).toBe("Dentera Imaging/المرضى/10234 - سارة أحمد القحطاني/patient.json");
    expect(JSON.parse(json.content!).createdBy).toBe("د. تجربة");
  });

  it("refuses a file number already used", async () => {
    await store.createPatient(patient());
    await expect(store.createPatient(patient({ id: crypto.randomUUID() }))).rejects.toBeInstanceOf(InputError);
  });

  it("finds things by labels, not names (renaming in Drive changes nothing)", async () => {
    const p = await store.createPatient(patient());
    for (const i of drive.current.items.values()) if (i.name.includes("10234")) i.name = "renamed by hand";
    expect((await store.getPatient(p.id)).fileNo).toBe("10234");
  });

  it("never overwrites someone else's change (version check)", async () => {
    const p = await store.createPatient(patient());
    const a = await store.getPatient(p.id);
    await store.updatePatient({ ...a, notes: "first" });
    await expect(store.updatePatient({ ...a, notes: "second" })).rejects.toBeInstanceOf(ConflictError);
  });

  it("resets statusSince when the status changes and renames the folder with the name", async () => {
    const p = await store.createPatient(patient());
    const got = await store.getPatient(p.id);
    const saved = await store.updatePatient({ ...got, status: "active", name: "سارة القحطاني" });
    expect(saved.statusSince).toBe(new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10));
    const folder = [...drive.current.items.values()].find((i) => i.appProperties.kind === "patientFolder")!;
    expect(folder.name).toBe("10234 - سارة القحطاني");
  });

  it("keeps visits in date order, in dated folders, and trashes them", async () => {
    const p = await store.createPatient(patient());
    const v = (date: string, label: string): Visit => ({ id: crypto.randomUUID(), patientId: p.id, date, type: "followup", label, createdAt: "" });
    await store.createVisit(v("2026-12-20", "متابعة 2"));
    const first = await store.createVisit({ ...v("2026-11-01", "قبل العلاج"), type: "records" });
    expect((await store.listVisits(p.id)).map((x) => x.label)).toEqual(["قبل العلاج", "متابعة 2"]);
    const folder = [...drive.current.items.values()].find((i) => i.appProperties.kind === "visitFolder" && i.appProperties.visitId === first.id)!;
    expect(folder.name).toBe("2026-11-01 - سجلات");
    await store.deleteVisit(p.id, first.id);
    expect((await store.listVisits(p.id)).map((x) => x.label)).toEqual(["متابعة 2"]);
  });

  it("files a photo in its slot (named), swaps slots, and sends the old one to unsorted", async () => {
    const p = await store.createPatient(patient());
    const v = await store.createVisit({ id: crypto.randomUUID(), patientId: p.id, date: "2026-12-01", type: "records", label: "قبل العلاج", createdAt: "" });
    const up = async (slot: string | null, name: string) => {
      const url = await store.startFileUpload({ patientId: p.id, visitId: v.id, kind: "photo", slot: slot as never, name, mime: "image/jpeg", size: 1000 });
      return url.split("/").pop()!;
    };
    const a = await up("ex_front", "IMG_1.JPG");
    const b = await up("ex_smile", "IMG_2.JPG");
    expect(drive.current.pathOf(a)).toBe(`Dentera Imaging/المرضى/10234 - سارة أحمد القحطاني/2026-12-01 - سجلات/صور/01-أمامي.jpg`);
    // Swap: a → ex_smile, b takes a's slot.
    const files = await store.assignSlot(a, "ex_smile");
    expect(files.find((f) => f.id === a)?.slot).toBe("ex_smile");
    expect(files.find((f) => f.id === b)?.slot).toBe("ex_front");
    expect(drive.current.items.get(b)!.name).toBe("01-أمامي.jpg");
    // A new upload into a taken slot sends the old one to «غير مصنف».
    await up("ex_smile", "IMG_3.JPG");
    const after = await store.listFiles(p.id);
    expect(after.find((f) => f.id === a)?.slot).toBeNull();
    expect(drive.current.pathOf(a)).toContain("/غير مصنف/");
    // Rotate / flip are kept as labels.
    const r = await store.updateFile(b, { rotate: 270, flip: true });
    expect(r).toMatchObject({ rotate: 270, flip: true });
    await store.trashFile(b);
    expect((await store.listFiles(p.id)).some((f) => f.id === b)).toBe(false);
  });

  it("deleting a patient needs the file number and trashes the folder", async () => {
    const p = await store.createPatient(patient());
    await expect(store.deletePatient(p.id, "999")).rejects.toBeInstanceOf(InputError);
    await store.deletePatient(p.id, "10234");
    expect(await store.listPatients()).toHaveLength(0);
  });

  it("saves the ceph record once per visit with a version check", async () => {
    const p = await store.createPatient(patient());
    const v = await store.createVisit({ id: crypto.randomUUID(), patientId: p.id, date: "2026-12-01", type: "records", label: "قبل العلاج", createdAt: "" });
    const c = await store.saveCeph({ patientId: p.id, visitId: v.id, fileId: "f", points: { S: { x: 1, y: 2 } }, updatedAt: "" });
    const again = await store.saveCeph({ ...c, points: { ...c.points, N: { x: 3, y: 4 } } });
    expect((await store.getCeph(p.id, v.id))?.points.N).toEqual({ x: 3, y: 4 });
    await expect(store.saveCeph({ ...c, points: {} })).rejects.toBeInstanceOf(ConflictError);
    expect(again.version).not.toBe(c.version);
  });
});

describe("who sees which patients", () => {
  const person = (id: string, name: string, role: ImagingUser["role"], doctorIds?: string[]): ImagingUser => ({ id, name, role, active: true, createdAt: "", doctorIds });
  const users = [
    person("d1", "د. مانع الأحمري", "doctor"),
    person("d2", "د. سارة", "doctor"),
    person("a1", "مساعدة", "assistant", ["d2"]),
    person("m1", "المدير", "manager"),
  ];
  const s = (): ImagingSettings => ({ rootFolderId: "ROOTFOLDER0001", key: "k", users });
  const as = (id: string) => {
    const u = users.find((x) => x.id === id)!;
    return new ImagingStore(s(), u.name, scopeFor(s(), u), doctorsFor(s(), u));
  };
  beforeEach(() => {
    drive.current = new FakeDrive();
  });

  it("files a doctor's new patient under them, and hides it from other doctors", async () => {
    const p = await as("d1").createPatient(patient({ doctor: "anything", doctorId: "d2" }));
    expect(p).toMatchObject({ doctorId: "d1", doctor: "د. مانع الأحمري" });
    expect((await as("d1").listPatients()).map((x) => x.id)).toEqual([p.id]);
    expect(await as("d2").listPatients()).toEqual([]);
    await expect(as("d2").getPatient(p.id)).rejects.toBeInstanceOf(InputError);
    await expect(as("d2").assertPatient(p.id)).rejects.toBeInstanceOf(InputError);
    expect(await as("m1").listPatients()).toHaveLength(1);
  });

  it("lets an assistant see and file only their doctors' patients", async () => {
    const mine = await as("d2").createPatient(patient({ fileNo: "1" }));
    const other = await as("d1").createPatient(patient({ fileNo: "2" }));
    expect((await as("a1").listPatients()).map((x) => x.id)).toEqual([mine.id]);
    await expect(as("a1").getPatient(other.id)).rejects.toBeInstanceOf(InputError);
    const filed = await as("a1").createPatient(patient({ fileNo: "3", doctorId: "d1" }));
    expect(filed.doctorId).toBe("d2"); // their only doctor
  });

  it("matches patients saved before doctor ids by the doctor's name, and hides their files", async () => {
    const old = await new ImagingStore(s(), "x").createPatient(patient({ fileNo: "9", doctor: "مانع الأحمري" }));
    expect(old.doctorId).toBeUndefined();
    expect((await as("d1").listPatients()).map((x) => x.id)).toEqual([old.id]);
    const v = await as("d1").createVisit({ id: crypto.randomUUID(), patientId: old.id, date: "2026-12-01", type: "records", label: "قبل العلاج", createdAt: "" });
    const url = await as("d1").startFileUpload({ patientId: old.id, visitId: v.id, kind: "photo", name: "a.jpg", mime: "image/jpeg", size: 10 });
    const fileId = url.split("/").pop()!;
    expect(await as("d1").getFile(fileId)).not.toBeNull();
    expect(await as("d2").getFile(fileId)).toBeNull();
  });

  it("lets a manager pick any doctor or keep an imported name", async () => {
    const p = await as("m1").createPatient(patient({ doctorId: "d2" }));
    expect(p).toMatchObject({ doctorId: "d2", doctor: "د. سارة" });
    const q = await as("m1").createPatient(patient({ fileNo: "77", doctor: "د. من النظام" }));
    expect(q).toMatchObject({ doctor: "د. من النظام" });
    expect(q.doctorId).toBeUndefined();
  });
});
