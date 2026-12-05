"use client";
// «تصدير ملف المريض»: the patient's whole record as one .zip, in the same folders as in Drive.

import { zip, type Zippable } from "fflate";
import type { Repo } from "@/lib/imaging/client/repo";
import { VISIT_FOLDERS, VISIT_TYPE_NAMES, type Patient, type StoredFile, type Visit } from "@/lib/imaging/types";

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
const enc = (o: unknown) => new TextEncoder().encode(JSON.stringify(o, null, 2));

function folderOf(f: StoredFile): string {
  if (f.kind === "photo") return f.slot ? VISIT_FOLDERS.photo : VISIT_FOLDERS.unsorted;
  if (f.kind === "xray") return VISIT_FOLDERS.xray;
  if (f.kind === "scan") return VISIT_FOLDERS.scan;
  if (f.kind === "studyModel") return VISIT_FOLDERS.studyModel;
  if (f.kind === "report") return VISIT_FOLDERS.report;
  return VISIT_FOLDERS.analysis;
}

export async function exportPatientZip(repo: Repo, patient: Patient, visits: Visit[], files: StoredFile[], onProgress: (done: number, total: number) => void): Promise<Blob> {
  const root = safe(`${patient.fileNo} - ${patient.name}`);
  const tree: Zippable = {};
  const put = (path: string, bytes: Uint8Array, store = false) => {
    tree[path] = store ? [bytes, { level: 0 }] : bytes;
  };
  put(`${root}/patient.json`, enc({ ...patient, version: undefined }));
  const visitDir = new Map(visits.map((v) => [v.id, `${root}/${safe(`${v.date} - ${VISIT_TYPE_NAMES[v.type]}`)}`]));
  for (const v of visits) put(`${visitDir.get(v.id)}/visit.json`, enc({ ...v, version: undefined }));
  const used = new Set<string>();
  let done = 0;
  for (const f of files) {
    const dir = f.kind === "post" ? `${root}/منشورات` : `${visitDir.get(f.visitId) ?? root}/${folderOf(f)}`;
    let path = `${dir}/${safe(f.fileName) || f.id}`;
    for (let n = 2; used.has(path); n++) path = `${dir}/${n}-${safe(f.fileName)}`;
    used.add(path);
    const bytes = new Uint8Array(await (await repo.fileBlob(f)).arrayBuffer());
    // Photos, PDFs and compressed scans don't shrink further: stored as they are.
    put(path, bytes, /^image\/|pdf|octet-stream/.test(f.mime));
    onProgress(++done, files.length);
  }
  return new Promise((resolve, reject) => zip(tree, (err, out) => (err ? reject(err) : resolve(new Blob([out.slice().buffer as ArrayBuffer], { type: "application/zip" })))));
}
