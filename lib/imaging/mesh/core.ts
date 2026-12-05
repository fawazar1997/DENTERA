// Meshes of intraoral scans, without the DOM (used in a Web Worker and in tests): parsing STL / PLY /
// OBJ, welding duplicate vertices into an indexed mesh, and the Draco codec.

import { BufferGeometry, Mesh as ThreeMesh, type Object3D } from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import type { Jaw } from "../types";

/** An indexed triangle mesh in mm. Colours, when the scan has them, as 0–255 RGB per vertex. */
export type Mesh = { positions: Float32Array; indices: Uint32Array; colors?: Uint8Array };

/** Triangles of the file, unindexed (each triangle's three corners), with colours if any. */
export function parseMesh(buffer: ArrayBuffer, name: string): { positions: Float32Array; colors?: Float32Array; indices?: Uint32Array } {
  const ext = name.toLowerCase().split(".").pop();
  let geoms: BufferGeometry[] = [];
  if (ext === "stl") geoms = [new STLLoader().parse(buffer)];
  else if (ext === "ply") geoms = [new PLYLoader().parse(buffer)];
  else if (ext === "obj") {
    const group = new OBJLoader().parse(new TextDecoder().decode(buffer));
    group.traverse((o: Object3D) => {
      if ((o as ThreeMesh).isMesh) geoms.push((o as ThreeMesh).geometry as BufferGeometry);
    });
  } else throw new Error("format");
  if (!geoms.length) throw new Error("empty");
  // One geometry: positions (+ colours), its own index if it has one.
  const parts = geoms.map((g) => {
    const pos = g.getAttribute("position").array as Float32Array;
    const col = g.getAttribute("color")?.array as Float32Array | undefined;
    const idx = g.getIndex()?.array;
    return { pos: new Float32Array(pos), col: col ? new Float32Array(col) : undefined, idx: idx ? Uint32Array.from(idx) : undefined };
  });
  if (parts.length === 1) return { positions: parts[0].pos, colors: parts[0].col, indices: parts[0].idx };
  // Several meshes (OBJ groups): flattened to unindexed triangles.
  const tri: number[] = [];
  for (const p of parts) {
    const n = p.idx ? p.idx.length : p.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const k = p.idx ? p.idx[i] : i;
      tri.push(p.pos[k * 3], p.pos[k * 3 + 1], p.pos[k * 3 + 2]);
    }
  }
  return { positions: new Float32Array(tri) };
}

/**
 * Welds duplicate vertices (positions within 1 µm, and the same colour) into one indexed mesh, and
 * drops triangles that collapse to a line or a point.
 */
export function weld(input: { positions: Float32Array; colors?: Float32Array; indices?: Uint32Array }, tolerance = 0.001): Mesh {
  const { positions, colors, indices } = input;
  const corners = indices ? indices.length : positions.length / 3;
  const map = new Map<string, number>();
  const outPos: number[] = [];
  const outCol: number[] = [];
  const outIdx = new Uint32Array(corners);
  const q = 1 / tolerance;
  for (let i = 0; i < corners; i++) {
    const v = indices ? indices[i] : i;
    const x = positions[v * 3];
    const y = positions[v * 3 + 1];
    const z = positions[v * 3 + 2];
    const c = colors ? [Math.round(colors[v * 3] * 255), Math.round(colors[v * 3 + 1] * 255), Math.round(colors[v * 3 + 2] * 255)] : null;
    const key = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}${c ? `,${c[0]},${c[1]},${c[2]}` : ""}`;
    let id = map.get(key);
    if (id === undefined) {
      id = outPos.length / 3;
      map.set(key, id);
      outPos.push(x, y, z);
      if (c) outCol.push(c[0], c[1], c[2]);
    }
    outIdx[i] = id;
  }
  // Drop degenerate triangles.
  const kept: number[] = [];
  for (let t = 0; t < outIdx.length; t += 3) {
    const a = outIdx[t];
    const b = outIdx[t + 1];
    const c = outIdx[t + 2];
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  return { positions: new Float32Array(outPos), indices: new Uint32Array(kept), colors: colors ? new Uint8Array(outCol) : undefined };
}

export function meshStats(m: Mesh): { triangles: number; vertices: number; size: [number, number, number]; min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = m.positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  return { triangles: m.indices.length / 3, vertices: m.positions.length / 3, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], min, max };
}

/** The jaw from the file name (upper / lower), else null (decided by geometry or by the user). */
export function jawFromName(name: string): Jaw | null {
  const n = name.toLowerCase();
  if (/upper|maxill|oberkiefer|علوي|maxilla|\bup\b|_u\b/.test(n)) return "upper";
  if (/lower|mandib|unterkiefer|سفلي|\blow\b|_l\b/.test(n)) return "lower";
  if (/bite|occlu|إطباق/.test(n)) return "bite";
  return null;
}

// --- Draco (behind a small interface, so another codec could replace it) ---

export type MeshCodec = { encode(m: Mesh): Uint8Array; decode(bytes: Uint8Array): Mesh };

/* eslint-disable @typescript-eslint/no-explicit-any */
/** A codec on a loaded Draco encoder / decoder module (draco3d API). */
export function dracoCodec(encoderModule: any, decoderModule?: any, opts = { positionBits: 14, colorBits: 8, level: 7 }): MeshCodec {
  return {
    encode(m: Mesh): Uint8Array {
      const E = encoderModule;
      const encoder = new E.Encoder();
      const builder = new E.MeshBuilder();
      const mesh = new E.Mesh();
      const points = m.positions.length / 3;
      builder.AddFacesToMesh(mesh, m.indices.length / 3, m.indices);
      builder.AddFloatAttributeToMesh(mesh, E.POSITION, points, 3, m.positions);
      if (m.colors) builder.AddUInt8Attribute(mesh, E.COLOR, points, 3, m.colors);
      const speed = 10 - opts.level;
      encoder.SetSpeedOptions(speed, speed);
      encoder.SetAttributeQuantization(E.POSITION, opts.positionBits);
      if (m.colors) encoder.SetAttributeQuantization(E.COLOR, opts.colorBits);
      encoder.SetEncodingMethod(E.MESH_EDGEBREAKER_ENCODING);
      const data = new E.DracoInt8Array();
      const length = encoder.EncodeMeshToDracoBuffer(mesh, data);
      const out = new Uint8Array(length);
      for (let i = 0; i < length; i++) out[i] = data.GetValue(i);
      E.destroy(data);
      E.destroy(mesh);
      E.destroy(builder);
      E.destroy(encoder);
      if (!length) throw new Error("draco-encode");
      return out;
    },
    decode(bytes: Uint8Array): Mesh {
      const D = decoderModule;
      if (!D) throw new Error("no-decoder");
      const decoder = new D.Decoder();
      const buffer = new D.DecoderBuffer();
      buffer.Init(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), bytes.byteLength);
      const mesh = new D.Mesh();
      const status = decoder.DecodeBufferToMesh(buffer, mesh);
      if (!status.ok()) throw new Error("draco-decode");
      const faces = mesh.num_faces();
      const points = mesh.num_points();
      const posAttr = decoder.GetAttribute(mesh, decoder.GetAttributeId(mesh, D.POSITION));
      const pa = new D.DracoFloat32Array();
      decoder.GetAttributeFloatForAllPoints(mesh, posAttr, pa);
      const positions = new Float32Array(points * 3);
      for (let i = 0; i < points * 3; i++) positions[i] = pa.GetValue(i);
      const indices = new Uint32Array(faces * 3);
      const ia = new D.DracoInt32Array();
      for (let f = 0; f < faces; f++) {
        decoder.GetFaceFromMesh(mesh, f, ia);
        indices[f * 3] = ia.GetValue(0);
        indices[f * 3 + 1] = ia.GetValue(1);
        indices[f * 3 + 2] = ia.GetValue(2);
      }
      let colors: Uint8Array | undefined;
      const colorId = decoder.GetAttributeId(mesh, D.COLOR);
      if (colorId >= 0) {
        const ca = new D.DracoUInt8Array();
        decoder.GetAttributeUInt8ForAllPoints(mesh, decoder.GetAttribute(mesh, colorId), ca);
        colors = new Uint8Array(points * 3);
        for (let i = 0; i < points * 3; i++) colors[i] = ca.GetValue(i);
        D.destroy(ca);
      }
      D.destroy(ia);
      D.destroy(pa);
      D.destroy(mesh);
      D.destroy(buffer);
      D.destroy(decoder);
      return { positions, indices, colors };
    },
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** A binary STL of a mesh (normals recomputed per face). */
export function toBinaryStl(m: Mesh): Uint8Array {
  const n = m.indices.length / 3;
  const out = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(out);
  dv.setUint32(80, n, true);
  let o = 84;
  const P = m.positions;
  for (let t = 0; t < n; t++) {
    const a = m.indices[t * 3] * 3;
    const b = m.indices[t * 3 + 1] * 3;
    const c = m.indices[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const val of [nx, ny, nz, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]]) {
      dv.setFloat32(o, val, true);
      o += 4;
    }
    o += 2;
  }
  return new Uint8Array(out);
}
