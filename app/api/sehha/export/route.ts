import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionUser } from "@/lib/auth";
import { canUseSection } from "@/lib/adminRoles";
import { getSettings } from "@/lib/db";
import { BRANCH_TABS, readSehha, sehhaBranch, sehhaRole, SEHHA_TABS, type SehhaRequest } from "@/lib/sehha";
import { sehhaText } from "@/lib/sehhaText";
import { multiSheetWorkbook } from "@/lib/xlsxWrite";

export const dynamic = "force-dynamic";

const dmy = (day: string) => {
  const [y, m, d] = day.split("-");
  return `${Number(d)}/${Number(m)}/${y}`;
};

/**
 * The requests as an Excel file with the spreadsheet's sheets and columns (and the status):
 * one branch's (?branch=) or both, for the supervisor's link (?key=) and the control panel only. The old spreadsheet's records
 * are in the supervisor's file only when the control panel shows them there.
 */
export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key") ?? "";
  const allowed = key
    ? (await sehhaRole(key)) === "supervisor"
    : canUseSection(await sessionUser(request.cookies.get(SESSION_COOKIE)?.value), "/sehha");
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const t = sehhaText("ar");
  const branch = sehhaBranch(request.nextUrl.searchParams.get("branch"));
  const { requests: all } = await readSehha();
  const requests = key && (await getSettings()).sehhaOldForSupervisor !== true ? all.filter((r) => r.status !== "archived") : all;
  const headers = [
    t.col.entryDate,
    t.col.fileNo,
    t.col.patientName,
    t.col.nationalId,
    t.col.birthDate,
    t.col.profession,
    t.col.employer,
    t.col.doctor,
    t.col.kind,
    t.col.leave,
    t.col.enteredBy,
    t.col.notes,
    t.col.status,
    t.companionName,
    t.relation,
    t.companionId,
    t.companionBirth,
    t.companionProfession,
    t.companionEmployer,
  ];
  const row = (r: SehhaRequest) => ({
    cells: [
      r.entryDate ? `${r.approx?.entryDate ? "≈ " : ""}${dmy(r.entryDate)}` : r.raw?.entryDate ?? "",
      r.fileNo ?? "",
      r.patientName,
      r.nationalId || r.raw?.nationalId || "",
      r.birthDate ? `${dmy(r.birthDate)} ${r.birthCal === "h" ? "هـ" : "م"}` : r.raw?.birthDate ?? "",
      r.profession ?? "",
      r.employer ?? "",
      r.doctor,
      t.kinds[r.kind],
      // An estimated date goes with what was written.
      !r.leaveFrom
        ? r.raw?.leave ?? ""
        : `${r.approx?.leave ? "≈ " : ""}${dmy(r.leaveFrom)}${r.leaveTo ? ` - ${dmy(r.leaveTo)}` : ""}${r.approx?.leave && r.raw?.leave ? ` (${t.written}: ${r.raw.leave})` : ""}`,
      r.enteredBy,
      r.notes ?? "",
      t.statuses[r.status],
      r.companion?.name ?? "",
      r.companion?.relation ? t.relations[r.companion.relation] : "",
      r.companion?.nationalId ?? "",
      r.companion?.birthDate ? `${dmy(r.companion.birthDate)} ${r.companion.birthCal === "h" ? "هـ" : "م"}` : "",
      r.companion?.profession ?? "",
      r.companion?.employer ?? "",
    ],
  });
  const sorted = [...requests].sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.createdAt.localeCompare(b.createdAt));
  const file = multiSheetWorkbook(
    (branch ? BRANCH_TABS[branch] : SEHHA_TABS).map((tab) => ({
      sheet: t.tabs[tab],
      headers,
      widths: [14, 12, 28, 16, 16, 18, 26, 22, 14, 24, 20, 30, 18, 28, 14, 18, 18, 18, 26],
      textColumns: [1, 3, 15],
      rtl: true,
      rows: sorted.filter((r) => r.tab === tab).map(row),
    }))
  );
  const name = `بيانات_المراجعين_لمنصة_صحة_${branch ? `${t.branches[branch].replace(" ", "_")}_` : ""}${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new NextResponse(Buffer.from(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="sehha.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
