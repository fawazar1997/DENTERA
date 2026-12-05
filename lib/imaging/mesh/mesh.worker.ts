/// <reference lib="webworker" />
// Heavy mesh work, off the page: parse a scan and weld it into an indexed mesh. (Draco runs in its
// own worker, public/draco/encode-worker.js.) In: { id, op: "weld", name, buffer }.

import { jawFromName, meshStats, parseMesh, weld, type Mesh } from "./core";
import { makeStudyModels } from "./studyModels";

declare const self: DedicatedWorkerGlobalScope;

type Req = { id: string; op: "weld"; name: string; buffer: ArrayBuffer } | { id: string; op: "studyModels"; upper: Mesh; lower: Mesh };

self.onmessage = (e: MessageEvent<Req>) => {
  if (e.data.op === "studyModels") {
    const { id, upper, lower } = e.data;
    try {
      self.postMessage({ id, step: "models" });
      const r = makeStudyModels(upper, lower);
      self.postMessage({ id, done: true, ...r }, [r.upper.positions.buffer, r.upper.indices.buffer, r.lower.positions.buffer, r.lower.indices.buffer]);
    } catch (err) {
      self.postMessage({ id, error: err instanceof Error ? err.message : "models" });
    }
    return;
  }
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
