import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const draco = require("draco3d");
import { dracoCodec, meshStats, parseMesh, toBinaryStl, weld, jawFromName } from "@/lib/imaging/mesh/core";
import { sampleArch } from "@/lib/imaging/mesh/sampleArch";

describe("scan compression", () => {
  it("parses a binary STL, welds it, and survives a Draco round trip (same triangles, error < 0.01 mm)", async () => {
    const arch = sampleArch("lower");
    const stl = toBinaryStl(arch);
    const parsed = parseMesh(stl.slice().buffer, "LowerJaw.stl");
    expect(parsed.positions.length / 9).toBe(arch.indices.length / 3);
    const welded = weld(parsed);
    // An STL repeats every vertex ~6 times; welding brings it back to the grid's vertices.
    expect(welded.positions.length / 3).toBeLessThanOrEqual(arch.positions.length / 3);
    expect(welded.indices.length).toBe(arch.indices.length);
    const [enc, dec] = await Promise.all([draco.createEncoderModule({}), draco.createDecoderModule({})]);
    const codec = dracoCodec(enc, dec);
    const bytes = codec.encode(welded);
    expect(bytes.byteLength).toBeLessThan(stl.byteLength / 5);
    const back = codec.decode(bytes);
    expect(back.indices.length / 3).toBe(welded.indices.length / 3);
    // Every decoded vertex is within 0.01 mm of an original one (grid lookup).
    const cell = 0.05;
    const grid = new Map<string, number[]>();
    const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (let i = 0; i < welded.positions.length; i += 3) {
      const k = key(welded.positions[i], welded.positions[i + 1], welded.positions[i + 2]);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    }
    let worst = 0;
    for (let i = 0; i < back.positions.length; i += 3) {
      const [x, y, z] = [back.positions[i], back.positions[i + 1], back.positions[i + 2]];
      let best = Infinity;
      const [gx, gy, gz] = [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++)
        for (const j of grid.get(`${gx + a},${gy + b},${gz + c}`) ?? []) best = Math.min(best, Math.hypot(welded.positions[j] - x, welded.positions[j + 1] - y, welded.positions[j + 2] - z));
      worst = Math.max(worst, best);
    }
    expect(worst).toBeLessThan(0.01);
    expect(meshStats(back).triangles).toBe(meshStats(welded).triangles);
  });

  it("keeps PLY vertex colours", async () => {
    const arch = sampleArch("upper", { segments: 40, across: 8 });
    const header = `ply\nformat ascii 1.0\nelement vertex ${arch.positions.length / 3}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face ${arch.indices.length / 3}\nproperty list uchar int vertex_indices\nend_header\n`;
    let body = "";
    for (let i = 0; i < arch.positions.length / 3; i++) body += `${arch.positions[i * 3]} ${arch.positions[i * 3 + 1]} ${arch.positions[i * 3 + 2]} ${arch.colors![i * 3]} ${arch.colors![i * 3 + 1]} ${arch.colors![i * 3 + 2]}\n`;
    for (let t = 0; t < arch.indices.length; t += 3) body += `3 ${arch.indices[t]} ${arch.indices[t + 1]} ${arch.indices[t + 2]}\n`;
    const welded = weld(parseMesh(new TextEncoder().encode(header + body).buffer as ArrayBuffer, "scan.ply"));
    expect(welded.colors).toBeDefined();
    const [enc, dec] = await Promise.all([draco.createEncoderModule({}), draco.createDecoderModule({})]);
    const codec = dracoCodec(enc, dec);
    expect(codec.decode(codec.encode(welded)).colors?.length).toBe(welded.colors!.length);
  });

  it("reads the jaw from the file name", () => {
    expect(jawFromName("UpperJaw.stl")).toBe("upper");
    expect(jawFromName("patient_mandible.ply")).toBe("lower");
    expect(jawFromName("فك علوي.stl")).toBe("upper");
    expect(jawFromName("scan1.stl")).toBeNull();
  });
});
