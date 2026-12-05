"use client";
// The page's side of the mesh workers: parse + weld (mesh.worker.ts), then Draco (encode-worker.js).

import type { Jaw } from "../types";
import type { Mesh } from "./core";

export type Compressed = { drc: Uint8Array; originalBytes: number; stats: { triangles: number; size: [number, number, number] }; jaw: Jaw | null; hasColors: boolean; mesh: Mesh };

type Pending = { resolve: (r: never) => void; reject: (e: Error) => void; onStep?: (s: string) => void };
const calls = new Map<string, Pending>();
const listen = (w: Worker) => {
  w.onmessage = (e: MessageEvent<{ id: string; step?: string; done?: boolean; error?: string; drc?: Uint8Array }>) => {
    const c = calls.get(e.data.id);
    if (!c) return;
    if (e.data.step) return c.onStep?.(e.data.step);
    calls.delete(e.data.id);
    if (e.data.error) c.reject(new Error(e.data.error));
    else c.resolve(e.data as never);
  };
  return w;
};
let welder: Worker | null = null;
let encoder: Worker | null = null;
const call = <T>(w: Worker, msg: Record<string, unknown>, transfer: Transferable[], onStep?: (s: string) => void) =>
  new Promise<T>((resolve, reject) => {
    const id = crypto.randomUUID();
    calls.set(id, { resolve: resolve as never, reject, onStep });
    w.postMessage({ ...msg, id }, transfer);
  });

/** Parses and welds a scan (worker 1), then compresses it with Draco (worker 2). */
export async function compressScan(file: File, onStep?: (s: string) => void): Promise<Compressed> {
  welder ??= listen(new Worker(new URL("./mesh.worker.ts", import.meta.url)));
  encoder ??= listen(new Worker("/draco/encode-worker.js"));
  const buffer = await file.arrayBuffer();
  const originalBytes = buffer.byteLength;
  const w = await call<{ mesh: Mesh; stats: Compressed["stats"]; jaw: Jaw | null }>(welder, { op: "weld", name: file.name, buffer }, [buffer], onStep);
  onStep?.("encode");
  // Copies go to the encoder; the mesh stays here (for study models).
  const positions = w.mesh.positions.slice();
  const indices = w.mesh.indices.slice();
  const colors = w.mesh.colors?.slice();
  const e = await call<{ drc: Uint8Array }>(encoder, { positions, indices, colors, positionBits: 14, colorBits: 8, level: 7 }, [positions.buffer, indices.buffer, ...(colors ? [colors.buffer] : [])]);
  return { drc: e.drc, originalBytes, stats: w.stats, jaw: w.jaw, hasColors: Boolean(w.mesh.colors), mesh: w.mesh };
}
