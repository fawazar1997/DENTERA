"use client";
// The browser's own database (IndexedDB through Dexie): a cache of thumbnails, the upload queue
// (files wait here until they reach Drive, also across a reload or a lost connection), and — for
// development, tests and sample data only — a full local copy of the record (LocalRepo).

import Dexie, { type Table } from "dexie";
import type { CephRecord, Patient, Post, StoredFile, Visit } from "../types";

export type QueuedUpload = {
  id: string;
  /** The page's link key (each link has its own queue). */
  key: string;
  meta: {
    patientId: string;
    visitId: string;
    kind: StoredFile["kind"];
    slot?: StoredFile["slot"];
    jaw?: StoredFile["jaw"];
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
  blob: Blob;
  thumb?: Blob;
  /** Google's resumable session (kept so a reload resumes instead of starting over). */
  sessionUrl?: string;
  sent: number;
  state: "waiting" | "sending" | "failed";
  error?: string;
  addedAt: number;
};

class ImagingDb extends Dexie {
  thumbs!: Table<{ id: string; blob: Blob; at: number }, string>;
  uploads!: Table<QueuedUpload, string>;
  // LocalRepo
  patients!: Table<Patient, string>;
  visits!: Table<Visit, string>;
  files!: Table<StoredFile, string>;
  blobs!: Table<{ id: string; blob: Blob }, string>;
  ceph!: Table<CephRecord & { key: string }, string>;
  posts!: Table<Post, string>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({
      thumbs: "id, at",
      uploads: "id, key, addedAt",
      patients: "id, fileNo, updatedAt",
      visits: "id, patientId, date",
      files: "id, patientId, visitId",
      blobs: "id",
      ceph: "key, visitId",
      posts: "id, patientId",
    });
  }
}

let db: ImagingDb | null = null;
export function imagingDb(): ImagingDb {
  db ??= new ImagingDb("dentera-imaging");
  return db;
}
/** A separate database for the local (sample / test) record. */
let localDb: ImagingDb | null = null;
export function localImagingDb(): ImagingDb {
  localDb ??= new ImagingDb("dentera-imaging-local");
  return localDb;
}
