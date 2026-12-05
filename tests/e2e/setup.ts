// Before the smoke test: a link key in the local settings, and fixture files (photos, X-rays, scans).
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { readImagingSettings, saveImagingSettings } from "../../lib/imaging/access";
import { toBinaryStl } from "../../lib/imaging/mesh/core";
import { sampleArch } from "../../lib/imaging/mesh/sampleArch";

export const FIXTURES = path.join(process.cwd(), "test-results", "imaging-fixtures");

export default async function setup() {
  const s = await readImagingSettings(true);
  if (!s.key) {
    s.key = "e2e-imaging-key";
    await saveImagingSettings(s);
  }
  process.env.IMAGING_E2E_KEY = s.key;
  fs.mkdirSync(FIXTURES, { recursive: true });
  for (let i = 0; i < 9; i++) {
    const hue = i * 37;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="hsl(${hue},55%,60%)"/><circle cx="600" cy="450" r="280" fill="hsl(${(hue + 180) % 360},55%,45%)"/></svg>`;
    await sharp(Buffer.from(svg)).jpeg().toFile(path.join(FIXTURES, `photo-${i + 1}.jpg`));
  }
  const grey = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#111"/><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 3}" ry="${h / 3}" fill="#bbb"/></svg>`;
  await sharp(Buffer.from(grey(2000, 1000))).jpeg().toFile(path.join(FIXTURES, "xray-opg.jpg"));
  await sharp(Buffer.from(grey(1000, 1250))).jpeg().toFile(path.join(FIXTURES, "xray-ceph.jpg"));
  fs.writeFileSync(path.join(FIXTURES, "UpperJaw.stl"), toBinaryStl(sampleArch("upper", { segments: 300, across: 50 })));
  fs.writeFileSync(path.join(FIXTURES, "LowerJaw.stl"), toBinaryStl(sampleArch("lower", { segments: 300, across: 50 })));
}
