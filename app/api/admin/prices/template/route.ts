import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionUser } from "@/lib/auth";
import { canUseSection } from "@/lib/adminRoles";
import { getPriceList, priceListWorkbook } from "@/lib/prices";

export const dynamic = "force-dynamic";

/** Control panel → قائمة الأسعار: the list as an Excel file to edit and upload again. */
export async function GET(request: NextRequest) {
  if (!canUseSection(await sessionUser(request.cookies.get(SESSION_COOKIE)?.value), "/prices")) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "ar";
  const bytes = priceListWorkbook(await getPriceList(), locale);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="dentera-price-list.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
