// A signature image (a saved PNG with no background, a scan, or a photo on paper) turned into a
// clean transparent PNG for the e-signature: used by the control panel's saved signatures and by
// signers who upload their own. Server only (sharp).

/** The largest signature image a signing accepts (lib/esignTypes.ts MAX_ESIGN_IMAGE_BYTES is 300 KB). */
const MAX_OUT = 280 * 1024;

/**
 * A clean PNG of the signature, or null when the image can't be read or holds too little ink.
 * - A PNG that already has a transparent background keeps it (only trimmed and sized).
 * - Anything else (paper, white background, JPEG, a photo): the paper is made transparent (how dark
 *   each dot is becomes how solid it is). The ink keeps its own colour, or turns black when `black`.
 */
export async function cleanSignature(input: Buffer, black = false): Promise<Uint8Array | null> {
  try {
    const sharp = (await import("sharp")).default;
    const base = sharp(input).rotate();
    const meta = await sharp(input).metadata();
    let rgba: Buffer;
    let width: number;
    let height: number;

    // Already transparent? (an alpha channel with a real share of clear dots)
    let keepAlpha = false;
    if (meta.hasAlpha) {
      const { data, info } = await base
        .clone()
        .resize({ width: 1400, height: 700, fit: "inside", withoutEnlargement: true })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const n = info.width * info.height;
      let clear = 0;
      for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 16) clear++;
      if (clear > n * 0.2) {
        keepAlpha = true;
        rgba = data;
        width = info.width;
        height = info.height;
        if (black)
          for (let i = 0; i < n; i++) {
            data[i * 4] = 12;
            data[i * 4 + 1] = 12;
            data[i * 4 + 2] = 14;
          }
      }
    }

    if (!keepAlpha) {
      const { data, info } = await base
        .clone()
        .flatten({ background: "#ffffff" })
        .resize({ width: 1400, height: 700, fit: "inside", withoutEnlargement: true })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      width = info.width;
      height = info.height;
      const n = width * height;
      // Brightness of each dot, stretched so the paper is white and the ink darkest (like «normalise»).
      const lum = new Float32Array(n);
      const histogram = new Uint32Array(256);
      for (let i = 0; i < n; i++) {
        const l = 0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2];
        lum[i] = l;
        histogram[Math.round(l)]++;
      }
      const percentile = (p: number) => {
        let sum = 0;
        for (let v = 0; v < 256; v++) if ((sum += histogram[v]) >= n * p) return v;
        return 255;
      };
      // The darkest few dots are the ink, even for a small signature on a big photo of the page.
      const low = percentile(0.0005);
      const high = percentile(0.995);
      // No dark marks on the paper (a blank or flat image): nothing to sign with.
      if (high - low < 40) return null;
      rgba = Buffer.alloc(n * 4);
      for (let i = 0; i < n; i++) {
        const v = Math.min(255, Math.max(0, ((lum[i] - low) / (high - low)) * 255));
        // Paper (light) → clear; ink (dark) → solid, with a soft edge.
        const alpha = v >= 215 ? 0 : v <= 110 ? 255 : Math.round(((215 - v) / 105) * 255);
        if (black) {
          rgba[i * 4] = 12;
          rgba[i * 4 + 1] = 12;
          rgba[i * 4 + 2] = 14;
        } else {
          // The ink's own colour, without the paper that showed through a light stroke.
          const a = Math.max(alpha / 255, 0.35);
          for (let c = 0; c < 3; c++) {
            const seen = data[i * 3 + c];
            rgba[i * 4 + c] = Math.round(Math.min(255, Math.max(0, (seen - (1 - a) * 255) / a)));
          }
        }
        rgba[i * 4 + 3] = alpha;
      }
    }

    // Too little ink, or a solid block (a photo, not a signature): refused.
    let ink = 0;
    const total = width! * height!;
    for (let i = 0; i < total; i++) if (rgba![i * 4 + 3] > 128) ink++;
    if (ink < 50 || ink > total * 0.6) return null;

    const out = (size: number, palette = false) =>
      sharp(rgba!, { raw: { width: width!, height: height!, channels: 4 } })
        .trim({ threshold: 1 })
        .resize({ width: size, height: Math.round(size / 2), fit: "inside", withoutEnlargement: true })
        .png(palette ? { palette: true, colours: 64 } : {})
        .toBuffer();
    let png = await out(900);
    if (png.length > MAX_OUT) png = await out(900, true);
    if (png.length > MAX_OUT) png = await out(600, true);
    return png.length > MAX_OUT ? null : new Uint8Array(png);
  } catch {
    return null;
  }
}
