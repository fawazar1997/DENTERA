import type { SehhaRequest } from "@/lib/sehhaShared";
import type { SehhaText } from "@/lib/sehhaText";

/** A day as it's pasted into a form: 05/12/2026. */
export const pasteDay = (day: string) => (day ? day.split("-").reverse().join("/") : "");

/** The whole request as text, a line each, for a message or a note; what is empty is left out. */
export function requestText(r: SehhaRequest, t: SehhaText): string {
  const cal = (c?: "h" | "g") => (c === "h" ? t.hijri : t.greg);
  const c = r.companion;
  const leave = r.leaveFrom ? `${r.approx?.leave ? "≈ " : ""}${pasteDay(r.leaveFrom)}${r.leaveTo ? ` - ${pasteDay(r.leaveTo)}` : ""}` : r.raw?.leave;
  const lines: [string, string | undefined][] = [
    [t.col.patientName, r.patientName],
    [t.col.fileNo, r.fileNo],
    [t.col.nationalId, r.nationalId || r.raw?.nationalId],
    [t.col.birthDate, r.birthDate ? `${pasteDay(r.birthDate)} ${cal(r.birthCal)}` : r.raw?.birthDate],
    [t.col.profession, r.profession],
    [t.col.employer, r.employer],
    [t.col.doctor, r.doctor === "—" ? "" : r.doctor],
    [t.col.kind, t.kinds[r.kind]],
    [t.col.leave, leave],
    [t.companionName, c && (c.relation ? `${c.name} (${t.relations[c.relation]})` : c.name)],
    [t.companionId, c?.nationalId],
    [t.companionBirth, c?.birthDate && `${pasteDay(c.birthDate)} ${cal(c.birthCal)}`],
    [t.companionProfession, c?.profession],
    [t.companionEmployer, c?.employer],
    [t.col.notes, r.notes],
  ];
  return lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
}
