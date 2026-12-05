/// <reference lib="webworker" />
// Heavy mesh work, off the page: parse a scan and weld it into an indexed mesh. (Draco runs in its
// own worker, public/draco/encode-worker.js.) In: { id, op: "weld", name, buffer }.

import { jawFromName, meshStats, parseMesh, weld } from "./core";

declare const self: DedicatedWorkerGlobalScope;

type Req = { id: string; op: "weld"; name: string; buffer: ArrayBuffer };

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, name, buffer } = e.data;
  try {
    self.postMessage({ id, step: "parse" });
    const parsed = parseMesh(buffer, name);
    self.postMessage({ id, step: "weld" });
    const mesh = weld(parsed);
    const stats = meshStats(mesh);
    const transfer: Transferable[] = [mesh.positions.buffer, mesh.indices.buffer];
    if (mesh.colors) transfer.push(mesh.colors.buffer);
    self.postMessage({ id, done: true, mesh, stats, jaw: jawFromName(name) }, transfer);
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : "mesh" });
  }
};
