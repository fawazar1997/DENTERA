// The «الأطباء» tab's commissions part: a month's lines (approved, or an estimate before approval),
// with payments, and the year so far per doctor. Built on the server; rates included (both copies,
// by the clinic's choice).

import { monthLines, readMonth, readMonths, readRules, type CommBranch, type CommLine, type CommPayment } from "./commissions";

export type CommissionsView = {
  month: string;
  approvedAt: string | null;
  lines: (CommLine & { paid: CommPayment | null })[];
  /** The year of the month, approved months only, per doctor. */
  year: { doctorId: string; name: string; branch: CommBranch; months: number; net: number; paid: number; due: number }[];
  hasRules: boolean;
};

export async function loadCommissionsView(month: string, branch: "all" | CommBranch): Promise<CommissionsView> {
  const [rules, data, all] = await Promise.all([readRules(), readMonth(month), readMonths()]);
  const inBranch = (l: { branch: CommBranch }) => branch === "all" || l.branch === branch;
  const lines = monthLines(data, rules)
    .filter(inBranch)
    .map((l) => ({ ...l, paid: data.payments[l.doctorId] ?? null }))
    .sort((a, b) => b.net - a.net);
  const year = new Map<string, CommissionsView["year"][number]>();
  for (const m of all.filter((x) => x.slice(0, 4) === month.slice(0, 4))) {
    const md = m === month ? data : await readMonth(m);
    if (!md.approved) continue;
    for (const l of Object.values(md.approved.lines).filter(inBranch)) {
      const y = year.get(l.doctorId) ?? { doctorId: l.doctorId, name: l.name, branch: l.branch, months: 0, net: 0, paid: 0, due: 0 };
      y.months++;
      y.net += l.net;
      const paid = md.payments[l.doctorId];
      if (paid) y.paid += paid.amount;
      else if (l.net > 0) y.due += l.net;
      year.set(l.doctorId, y);
    }
  }
  return {
    month,
    approvedAt: data.approved?.at ?? null,
    lines: data.income || data.approved ? lines : [],
    year: [...year.values()].sort((a, b) => b.net - a.net),
    hasRules: rules.doctors.length > 0,
  };
}
