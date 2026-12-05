import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { IMAGING_COOKIE, keyMatches, readImagingSettings, sessionUserOf, type ImagingSettings, type ImagingUser } from "./access";

/** The settings and signed-in person for an imaging API call; or the reply to send (404 / 401). */
export async function imagingGuard(key: string): Promise<{ settings: ImagingSettings; user: ImagingUser } | NextResponse> {
  const settings = await readImagingSettings();
  if (!keyMatches(settings, key)) return NextResponse.json({ error: "not-found" }, { status: 404 });
  const user = sessionUserOf(settings, cookies().get(IMAGING_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "signed-out" }, { status: 401 });
  return { settings, user };
}
