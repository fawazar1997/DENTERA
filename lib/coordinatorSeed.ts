// A distribution set up from the server's settings (COORDINATORS_SEED, never in the code):
// {"from":"YYYY-MM-DD","rows":[["coordinator","doctor (Arabic)","branch","target"],…]}.
// Applied once per distinct setting (its fingerprint is kept with the assignments).

import { createHash } from "node:crypto";
import { getDoctors } from "./db";
import { partnerDoctor } from "./financeNames";
import { applyDistribution, branchOfText, isDay, readCoordinators, saveCoordinators } from "./coordinators";

export async function applyCoordinatorsSeed(): Promise<{ applied: boolean; added: number; unmatched: number }> {
  const raw = process.env.COORDINATORS_SEED;
  if (!raw) return { applied: false, added: 0, unmatched: 0 };
  const seed = JSON.parse(raw) as { from: string; rows: [string, string, string, number | string][] };
  if (!isDay(seed.from) || !Array.isArray(seed.rows)) throw new Error("seed format");
  const fingerprint = createHash("sha256").update(raw).digest("hex").slice(0, 16);
  const data = await readCoordinators();
  if (data.seeded === fingerprint) return { applied: false, added: 0, unmatched: 0 };
  const doctors = await getDoctors();
  const rows = seed.rows.map(([coordinator, doctor, branch, target], i) => ({
    line: i + 1,
    coordinator: String(coordinator).trim(),
    doctor: String(doctor).trim(),
    branch: branchOfText(String(branch)),
    target: Number(String(target).replace(/[,\s]/g, "")) || 0,
    doctorId: partnerDoctor(String(doctor), doctors)?.id,
  }));
  const { added, unmatched } = applyDistribution(data, rows, seed.from);
  data.seeded = fingerprint;
  await saveCoordinators(data);
  // Doctors' names only (the server's own log), so an unmatched one can be fixed.
  console.log(`coordinators seed: ${added} assignments from ${seed.from}; unmatched: ${unmatched.join("، ") || "none"}`);
  return { applied: true, added, unmatched: unmatched.length };
}
