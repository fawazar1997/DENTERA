import { NextResponse, type NextRequest } from "next/server";
import {
  IMAGING_COOKIE,
  keyMatches,
  loginBlocked,
  loginFailed,
  loginSucceeded,
  readImagingSettings,
  saveImagingSettings,
  SESSION_MAX_AGE,
  sessionToken,
  userForCode,
} from "@/lib/imaging/access";

export const dynamic = "force-dynamic";

const ipOf = (req: NextRequest) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";

/** Signs in with an access code (the secret link's key in the address). */
export async function POST(req: NextRequest, { params }: { params: { key: string } }) {
  const settings = await readImagingSettings(true);
  if (!keyMatches(settings, params.key)) return NextResponse.json({ error: "not-found" }, { status: 404 });
  const ip = ipOf(req);
  if (loginBlocked(ip)) return NextResponse.json({ error: "wait" }, { status: 429 });
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const user = userForCode(settings, String(code ?? ""));
  if (!user) {
    loginFailed(ip);
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "wrong-code" }, { status: 401 });
  }
  loginSucceeded(ip);
  user.lastLoginAt = new Date().toISOString();
  await saveImagingSettings(settings).catch(() => undefined);
  const res = NextResponse.json({ ok: true, name: user.name });
  res.cookies.set(IMAGING_COOKIE, sessionToken(settings, user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

/** Signs out. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(IMAGING_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
