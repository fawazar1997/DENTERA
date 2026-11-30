import { NextRequest, NextResponse } from "next/server";
import { ingestKeyOk } from "@/lib/finance";
import { isMonth, readMonth, saveMonth } from "@/lib/commissions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * The robot sends the doctors' commission figures here, already added up per doctor (no invoice
 * or patient rows): multipart «file» = JSON { name: { patientNet, tax } } (kind «income», the
 * Doctors Income Report) or { name: total } (kind «materials», the Released Items Report), with
 * «month» = YYYY-MM. An approved month is never changed. The answer gives counts only.
 */
export async function POST(request: NextRequest) {
  if (!ingestKeyOk(request.headers.get("authorization"))) return reply(401, { ok: false });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply(400, { ok: false, error: "form" });
  }
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "");
  const month = String(form.get("month") ?? "");
  if (!(file instanceof File) || !file.size || file.size > 1024 * 1024) return reply(400, { ok: false, error: "file" });
  if ((kind !== "income" && kind !== "materials") || !isMonth(month)) return reply(400, { ok: false, error: "fields" });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await file.text());
  } catch {
    return reply(400, { ok: false, error: "json" });
  }
  const finite = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const names = Object.keys(body).filter((n) => n.trim() && n.length <= 120);
  const data = await readMonth(month);
  if (data.approved) return reply(200, { ok: true, skipped: "approved", names: names.length });
  const at = new Date().toISOString();
  if (kind === "income") {
    const byName: Record<string, { patientNet: number; tax: number }> = {};
    for (const n of names) {
      const v = body[n] as { patientNet?: unknown; tax?: unknown };
      if (v && finite(v.patientNet) && finite(v.tax)) byName[n] = { patientNet: v.patientNet as number, tax: v.tax as number };
    }
    if (!Object.keys(byName).length) return reply(400, { ok: false, error: "empty" });
    data.income = { source: "robot", at, byName };
  } else {
    const byName: Record<string, number> = {};
    for (const n of names) if (finite(body[n])) byName[n] = body[n] as number;
    if (!Object.keys(byName).length) return reply(400, { ok: false, error: "empty" });
    data.materials = { source: "robot", at, byName };
  }
  await saveMonth(data);
  const stored = await readMonth(month);
  const count = Object.keys((kind === "income" ? stored.income?.byName : stored.materials?.byName) ?? {}).length;
  return reply(200, { ok: true, names: count });
}
