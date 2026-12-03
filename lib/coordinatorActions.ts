"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionUser, type AdminUser } from "./auth";
import { canUseSection } from "./adminRoles";
import { defaultLocale, isLocale, localePath } from "./i18n";
import { logActivity } from "./activity";
import { getDoctors } from "./db";
import {
  dayBefore,
  isDay,
  newCoordId,
  parseDistribution,
  readCoordinators,
  saveCoordinators,
  type Assignment,
  type CoordBranch,
} from "./coordinators";

// Control Panel → المنسقات → التوزيع (the admin).

const SECTION = "/coordinators";

async function requireCoordinators(): Promise<AdminUser> {
  const user = await sessionUser(cookies().get(SESSION_COOKIE)?.value);
  if (!user || !canUseSection(user, SECTION)) throw new Error("Unauthorized");
  return user;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const amount = (v: string) => {
  const n = Number(v.replace(/[,\s٬]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const branchOf = (v: string): CoordBranch => (v === "khamis" ? "khamis" : v === "both" ? "both" : "abha");

function back(f: FormData, query: string): never {
  const locale = str(f, "locale");
  redirect(localePath(isLocale(locale) ? locale : defaultLocale, `/admin/coordinators?tab=assign&${query}`));
}

function done() {
  revalidatePath("/[locale]/admin/coordinators", "page");
  revalidatePath("/[locale]/coordinators/[key]", "page");
}

export async function saveCoordinatorAction(f: FormData) {
  const user = await requireCoordinators();
  const name = str(f, "name").slice(0, 60);
  if (!name) back(f, "error=fields");
  const data = await readCoordinators();
  const id = str(f, "id");
  const existing = data.coordinators.find((c) => c.id === id);
  if (existing) {
    existing.name = name;
    existing.active = f.get("active") === "on";
  } else data.coordinators.push({ id: newCoordId(), name, active: true });
  await saveCoordinators(data);
  await logActivity(user, SECTION, existing ? "update" : "create", name);
  done();
  back(f, "saved=coordinator");
}

export async function saveAssignmentAction(f: FormData) {
  const user = await requireCoordinators();
  const data = await readCoordinators();
  const from = str(f, "from");
  const to = str(f, "to");
  const coordinatorId = str(f, "coordinatorId");
  const doctorId = str(f, "doctorId");
  if (!data.coordinators.some((c) => c.id === coordinatorId) || !doctorId || !isDay(from) || (to && (!isDay(to) || to < from))) back(f, "error=fields");
  const id = str(f, "id");
  const assignment: Assignment = {
    id: id || newCoordId(),
    coordinatorId,
    doctorId,
    branch: branchOf(str(f, "branch")),
    target: amount(str(f, "target")),
    from,
    ...(to ? { to } : {}),
  };
  data.assignments = id ? data.assignments.map((a) => (a.id === id ? assignment : a)) : [...data.assignments, assignment];
  await saveCoordinators(data);
  await logActivity(user, SECTION, id ? "update" : "create", `${from}${to ? ` → ${to}` : ""}`);
  done();
  back(f, `saved=assignment&coord=${coordinatorId}`);
}

export async function deleteAssignmentAction(f: FormData) {
  const user = await requireCoordinators();
  const data = await readCoordinators();
  data.assignments = data.assignments.filter((a) => a.id !== str(f, "id"));
  await saveCoordinators(data);
  await logActivity(user, SECTION, "delete", undefined);
  done();
  back(f, "saved=deleted");
}

/**
 * The distribution spreadsheet from a start date: each matched doctor's earlier open assignments end
 * the day before (later ones are replaced), and the coordinators are created when new.
 */
export async function importDistributionAction(f: FormData) {
  const user = await requireCoordinators();
  const from = str(f, "from");
  const file = f.get("file");
  if (!isDay(from) || !(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) back(f, "error=fields");
  let rows;
  try {
    rows = parseDistribution(new Uint8Array(await (file as File).arrayBuffer()), await getDoctors());
  } catch {
    back(f, "error=format");
  }
  const data = await readCoordinators();
  let added = 0;
  const unmatched: string[] = [];
  for (const r of rows) {
    if (!r.doctorId || !r.branch) {
      unmatched.push(r.doctor);
      continue;
    }
    let coord = data.coordinators.find((c) => c.name.replace(/\s+/g, "") === r.coordinator.replace(/\s+/g, ""));
    if (!coord) data.coordinators.push((coord = { id: newCoordId(), name: r.coordinator, active: true }));
    // The doctor's earlier assignments: end the day before; any starting on or after this date are replaced.
    data.assignments = data.assignments
      .filter((a) => a.doctorId !== r.doctorId || a.from < from)
      .map((a) => (a.doctorId === r.doctorId && (!a.to || a.to >= from) ? { ...a, to: dayBefore(from) } : a));
    data.assignments.push({ id: newCoordId(), coordinatorId: coord.id, doctorId: r.doctorId, branch: r.branch, target: r.target, from });
    added++;
  }
  await saveCoordinators(data);
  await logActivity(user, SECTION, "import", `${from}: ${added}`);
  done();
  const q = new URLSearchParams({ saved: "import", n: String(added) });
  if (unmatched.length) q.set("unmatched", unmatched.slice(0, 30).join("، "));
  back(f, q.toString());
}
