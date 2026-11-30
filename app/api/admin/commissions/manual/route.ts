import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionUser } from "@/lib/auth";
import { canUseSection } from "@/lib/adminRoles";
import { isMonth, manualWorkbook, readMonth, readRules } from "@/lib/commissions";

export const dynamic = "force-dynamic";

/** Control Panel → نسب الأطباء: the month's manual items as an Excel file to fill and upload again. */
export async function GET(request: NextRequest) {
  if (!canUseSection(await sessionUser(request.cookies.get(SESSION_COOKIE)?.value), "/commissions")) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!isMonth(month)) return NextResponse.json({ ok: false }, { status: 400 });
  const [data, rules] = await Promise.all([readMonth(month), readRules()]);
  return new NextResponse(Buffer.from(manualWorkbook(data, rules)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="dentera-commissions-${month}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
