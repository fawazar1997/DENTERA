// Doctors' names as shown: the English name on English pages and reports (when one is set in the
// control panel), the Arabic name otherwise. Filled from the signed-in person's doctor list.
import type { Patient } from "../types";
import { doctorKey } from "../types";
import { isEn } from "../lang";
import type { DoctorRef } from "./repo";

let known: DoctorRef[] = [];
export function setKnownDoctors(list: DoctorRef[]) {
  known = list;
}

/** A doctor's display name. */
export const doctorLabel = (d: Pick<DoctorRef, "name" | "nameEn">) => (isEn() && d.nameEn ? d.nameEn : d.name);

/** The patient's doctor as shown (patients saved before ids are matched by name). */
export function patientDoctor(p: Pick<Patient, "doctor" | "doctorId">): string {
  if (!isEn()) return p.doctor;
  const d = known.find((d) => d.id === p.doctorId) ?? known.find((d) => doctorKey(d.name) === doctorKey(p.doctor));
  return d?.nameEn || p.doctor;
}
