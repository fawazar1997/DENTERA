import { NextResponse, type NextRequest } from "next/server";
import { scopeFor } from "@/lib/imaging/access";
import { imagingGuard } from "@/lib/imaging/guard";
import { fileBytes, fileThumbnail, ImagingStore } from "@/lib/imaging/driveStore";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * A file's bytes for the signed-in browser: only files of this system. The browser asks for big
 * files in parts (Range, at most 4 MB each), so no reply is larger than the platform allows.
 * `?thumb=1`: Drive's small preview when it has one.
 */
export async function GET(req: NextRequest, { params }: { params: { key: string; id: string } }) {
  const g = await imagingGuard(params.key);
  if (g instanceof NextResponse) return g;
  const file = await new ImagingStore(g.settings, g.user.name, scopeFor(g.settings, g.user)).getFile(params.id).catch(() => null);
  if (!file) return NextResponse.json({ error: "not-found" }, { status: 404 });
  const headers = { "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" };
  if (req.nextUrl.searchParams.get("thumb")) {
    const t = await fileThumbnail(file.id).catch(() => null);
    if (t) return new NextResponse(t.body, { headers: { ...headers, "Content-Type": t.headers.get("content-type") ?? "image/jpeg" } });
    return NextResponse.json({ error: "no-thumb" }, { status: 404 });
  }
  let range = req.headers.get("range");
  // Never more than 4 MB in one reply.
  const m = range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = m ? Number(m[1]) : 0;
  const end = Math.min(m?.[2] ? Number(m[2]) : file.size - 1, start + 4 * 1024 * 1024 - 1, Math.max(0, file.size - 1));
  if (m || file.size > 4 * 1024 * 1024) range = `bytes=${start}-${end}`;
  const r = await fileBytes(file.id, range);
  if (!r.ok && r.status !== 206) return NextResponse.json({ error: "drive" }, { status: 502 });
  const out = new Headers(headers);
  out.set("Content-Type", file.mime);
  out.set("Accept-Ranges", "bytes");
  for (const h of ["content-length", "content-range"]) {
    const v = r.headers.get(h);
    if (v) out.set(h, v);
  }
  if (range && !out.get("content-range")) out.set("Content-Range", `bytes ${start}-${end}/${file.size}`);
  return new NextResponse(r.body, { status: range ? 206 : 200, headers: out });
}
