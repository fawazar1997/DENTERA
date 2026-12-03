// The coordinators' dashboard: for a month, each coordinator's doctors (by the assignments in force,
// each limited to its own dates and branches) with appointments, sales, treatment plans and new
// patients — the rules of the monthly coordinator decks. Built on the server; no patient data leaves.

import { getDoctors } from "./db";
import { officialDoctor, partnerDoctor } from "./financeNames";
import { readMonthLines } from "./finance";
import { readAppointmentsMonth } from "./opsAppointments";
import { readNewPatientsMonth, readPlansMonth, type PlanLine } from "./opsPlans";
import { monthEnd, readCoordinators, spanInMonth, type CoordBranch } from "./coordinators";
import type { Doctor } from "./types";
import type { Locale } from "./i18n";

type Br = "abha" | "khamis";

export type DoctorPerf = {
  assignmentId: string;
  doctorId: string;
  name: string;
  /** The other language's name (English under an Arabic name). */
  other: string;
  branch: CoordBranch;
  from: string;
  to: string;
  /** The full month, or only part of it (the target is then prorated). */
  partial: boolean;
  target: number;
  fullTarget: number;
  appts: { total: number; days: number; confirmed: number; completed: number; noShow: number; cancelled: number; rescheduled: number; waitAvg: number | null; insideAvg: number | null };
  sales: { revenue: number; invoices: number; avgInvoice: number | null };
  achievement: number | null;
  plans: { count: number; value: number; notStarted: number; paid: number; collection: number | null } | null;
  newPatients: { count: number; startedPlan: number } | null;
  /** Two-branch doctors: each branch's appointments and revenue. */
  split?: Record<Br, { appts: number; revenue: number }>;
};

export type CoordinatorPerf = {
  id: string;
  name: string;
  doctors: DoctorPerf[];
  totals: { revenue: number; target: number; achievement: number | null; reached: number; appts: number; plans: number; planValue: number; newPatients: number };
};

export type CoordinatorsView = {
  month: string;
  coordinators: CoordinatorPerf[];
  /** Doctors with activity in the month and no coordinator for it. */
  unassigned: { name: string; appts: number; revenue: number }[];
  has: { appts: boolean; sales: boolean; plans: boolean; newPatients: boolean; wait: boolean };
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const inScope = (scope: CoordBranch, b: string) => scope === "both" || scope === b;

export async function loadCoordinatorsView(month: string, locale: Locale): Promise<CoordinatorsView> {
  const [setup, doctors, appts, lines, plans, newPatients] = await Promise.all([
    readCoordinators(),
    getDoctors().catch(() => [] as Doctor[]),
    readAppointmentsMonth(month),
    readMonthLines(month).catch(() => null),
    readPlansMonth(month),
    readNewPatientsMonth(month),
  ]);
  const byId = new Map(doctors.map((d) => [d.id, d]));
  // PMS spellings → control panel doctor (the "- Khamis" suffix included).
  const cache = new Map<string, string | undefined>();
  const idOf = (pms: string) => {
    if (!pms) return undefined;
    if (!cache.has(pms)) cache.set(pms, (officialDoctor(pms, doctors) ?? (/[؀-ۿ]/.test(pms) ? partnerDoctor(pms, doctors) : undefined))?.id);
    return cache.get(pms);
  };
  const isDoctorName = (s: string) => /^\s*(dr|prof|د\.|أ\.د)/i.test(s) || Boolean(idOf(s));

  // Treatment plans: one per Treatment ID; doctor = most frequent named line, else its creator; a plan
  // created by staff goes to the one doctor the patient saw this month (else unassigned).
  const patientDoctors = new Map<string, Set<string>>();
  for (const a of appts) {
    const id = idOf(a.doctor);
    if (!a.pcode || !id) continue;
    (patientDoctors.get(a.pcode) ?? patientDoctors.set(a.pcode, new Set()).get(a.pcode)!).add(id);
  }
  type Plan = { doctorId?: string; created: string; khamis: boolean; amount: number; paid: number; started: boolean; pcode: string };
  const planList: Plan[] = [];
  if (plans) {
    const groups = new Map<string, PlanLine[]>();
    for (const l of plans) (groups.get(l.id) ?? groups.set(l.id, []).get(l.id)!).push(l);
    for (const ls of groups.values()) {
      const counts = new Map<string, number>();
      for (const l of ls) if (l.doctor) counts.set(l.doctor, (counts.get(l.doctor) ?? 0) + 1);
      const named = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const first = ls[0];
      let doctorId = named ? idOf(named) : isDoctorName(first.createdBy) ? idOf(first.createdBy) : undefined;
      if (!named && !isDoctorName(first.createdBy) && first.pcode) {
        const seen = patientDoctors.get(first.pcode);
        if (seen?.size === 1) doctorId = [...seen][0];
      }
      planList.push({
        doctorId,
        created: first.created,
        khamis: ls.some((l) => /khamis|خميس/i.test(l.clinic)),
        amount: first.amount,
        paid: first.paid,
        started: Boolean(named),
        pcode: first.pcode,
      });
    }
  }

  const coordinators: CoordinatorPerf[] = [];
  const covered = new Set<string>();
  const daysInMonth = Number(monthEnd(month).slice(8));
  for (const c of setup.coordinators) {
    const list: DoctorPerf[] = [];
    for (const a of setup.assignments.filter((x) => x.coordinatorId === c.id)) {
      const span = spanInMonth(a, month);
      if (!span) continue;
      const doc = byId.get(a.doctorId);
      const inSpan = (day: string) => day >= span.from && day <= span.to;
      covered.add(a.doctorId);
      // Appointments
      const my = appts.filter((x) => idOf(x.doctor) === a.doctorId && inScope(a.branch, x.branch) && inSpan(x.at.slice(0, 10)));
      const st = (re: RegExp) => my.filter((x) => re.test(x.status)).length;
      const waits = my.map((x) => x.waitMin).filter((v): v is number => typeof v === "number");
      const insides = my.map((x) => x.insideMin).filter((v): v is number => typeof v === "number" && v > 0);
      // Sales (the detailed lines: each line's own doctor)
      const sold = (lines?.lines ?? []).filter((l) => l.branch !== "lab" && !l.cancelled && inScope(a.branch, l.branch) && inSpan(l.date) && idOf(l.doctor) === a.doctorId);
      const revenue = r2(sold.reduce((s, l) => s + l.net, 0));
      const invoices = new Set(sold.map((l) => `${l.branch}|${l.inv}`)).size;
      // Plans
      // A plan's branch: Khamis when a line's clinic says so; else Abha for a doctor seen in both
      // branches this month; else the branch where the doctor had most appointments.
      const everywhere = appts.filter((x) => idOf(x.doctor) === a.doctorId);
      const inAbha = everywhere.filter((x) => x.branch === "abha").length;
      const inKhamis = everywhere.length - inAbha;
      const plainBranch: Br = inAbha && inKhamis ? "abha" : inKhamis > inAbha ? "khamis" : "abha";
      const myPlans = plans ? planList.filter((p) => p.doctorId === a.doctorId && inSpan(p.created) && inScope(a.branch, p.khamis ? "khamis" : plainBranch)) : null;
      const planPatients = new Set((myPlans ?? []).map((p) => p.pcode).filter(Boolean));
      // New patients (by the first doctor in the file; company-wide)
      const myNew = newPatients ? newPatients.filter((n) => idOf(n.firstDoctor) === a.doctorId && inSpan(n.added)) : null;
      const days = Math.round((Date.parse(span.to) - Date.parse(span.from)) / 86400_000) + 1;
      const target = r2((a.target * days) / daysInMonth);
      const perf: DoctorPerf = {
        assignmentId: a.id,
        doctorId: a.doctorId,
        name: doc ? (locale === "ar" ? doc.nameAr : doc.nameEn) : a.doctorId,
        other: doc ? (locale === "ar" ? doc.nameEn : doc.nameAr) : "",
        branch: a.branch,
        from: span.from,
        to: span.to,
        partial: days < daysInMonth,
        target,
        fullTarget: a.target,
        appts: {
          total: my.length,
          days: new Set(my.map((x) => x.at.slice(0, 10))).size,
          confirmed: my.filter((x) => x.confirmed).length,
          completed: st(/^left$/i),
          noShow: st(/no ?show/i),
          cancelled: my.filter((x) => /cancel/i.test(x.status) && !/resched/i.test(x.status)).length,
          rescheduled: st(/resched/i),
          waitAvg: waits.length ? Math.round(waits.reduce((s, v) => s + v, 0) / waits.length) : null,
          insideAvg: insides.length ? Math.round(insides.reduce((s, v) => s + v, 0) / insides.length) : null,
        },
        sales: { revenue, invoices, avgInvoice: invoices ? Math.round(revenue / invoices) : null },
        achievement: ratio(revenue, target),
        plans: myPlans
          ? {
              count: myPlans.length,
              value: r2(myPlans.reduce((s, p) => s + p.amount, 0)),
              notStarted: myPlans.filter((p) => !p.started).length,
              paid: r2(myPlans.reduce((s, p) => s + p.paid, 0)),
              collection: ratio(myPlans.reduce((s, p) => s + p.paid, 0), myPlans.reduce((s, p) => s + p.amount, 0)),
            }
          : null,
        newPatients: myNew ? { count: myNew.length, startedPlan: myNew.filter((n) => n.pcode && planPatients.has(n.pcode)).length } : null,
      };
      if (a.branch === "both")
        perf.split = Object.fromEntries(
          (["abha", "khamis"] as const).map((b) => [b, { appts: my.filter((x) => x.branch === b).length, revenue: r2(sold.filter((l) => l.branch === b).reduce((s, l) => s + l.net, 0)) }])
        ) as Record<Br, { appts: number; revenue: number }>;
      list.push(perf);
    }
    if (!list.length && !c.active) continue;
    list.sort((x, y) => (y.achievement ?? -1) - (x.achievement ?? -1));
    const revenue = r2(list.reduce((s, d) => s + d.sales.revenue, 0));
    const target = r2(list.reduce((s, d) => s + d.target, 0));
    coordinators.push({
      id: c.id,
      name: c.name,
      doctors: list,
      totals: {
        revenue,
        target,
        achievement: ratio(revenue, target),
        reached: list.filter((d) => (d.achievement ?? 0) >= 1).length,
        appts: list.reduce((s, d) => s + d.appts.total, 0),
        plans: list.reduce((s, d) => s + (d.plans?.count ?? 0), 0),
        planValue: r2(list.reduce((s, d) => s + (d.plans?.value ?? 0), 0)),
        newPatients: list.reduce((s, d) => s + (d.newPatients?.count ?? 0), 0),
      },
    });
  }

  // Doctors seen or billed this month with no coordinator for it.
  const loose = new Map<string, { appts: number; revenue: number }>();
  for (const x of appts) {
    const id = idOf(x.doctor);
    if (!id || covered.has(id)) continue;
    (loose.get(id) ?? loose.set(id, { appts: 0, revenue: 0 }).get(id)!).appts++;
  }
  for (const l of lines?.lines ?? []) {
    const id = idOf(l.doctor);
    if (!id || covered.has(id) || l.branch === "lab" || l.cancelled) continue;
    (loose.get(id) ?? loose.set(id, { appts: 0, revenue: 0 }).get(id)!).revenue += l.net;
  }
  const unassigned = [...loose.entries()]
    .map(([id, v]) => ({ name: byId.get(id) ? (locale === "ar" ? byId.get(id)!.nameAr : byId.get(id)!.nameEn) : id, appts: v.appts, revenue: r2(v.revenue) }))
    .filter((x) => x.appts > 0 || x.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue);

  return {
    month,
    coordinators,
    unassigned,
    has: { appts: appts.length > 0, sales: Boolean(lines?.lines.length), plans: Boolean(plans), newPatients: Boolean(newPatients), wait: appts.some((a) => typeof a.waitMin === "number") },
  };
}
