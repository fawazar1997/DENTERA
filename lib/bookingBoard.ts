import type { Locale } from "./i18n";
import { getDictionary } from "./dictionaries";
import { getBranches, getDepartments, getDoctors, getOffers } from "./db";
import { BOOKING_EXTENSIONS, getBookings } from "./bookings";
import type { BookingStatus } from "./types";
import type { BoardBooking, BoardLabels } from "@/components/BookingsBoard";
import type { BulkReassignLabels } from "@/components/BulkReassign";

/** Everything the call-center board needs, with names resolved. */
export async function getBookingsBoardData(locale: Locale) {
  const dict = getDictionary(locale);
  const a = dict.admin;
  const ar = locale === "ar";
  const [bookings, departments, doctors, branches, offers] = await Promise.all([
    getBookings(),
    getDepartments(),
    getDoctors(),
    getBranches(),
    getOffers(),
  ]);
  const offerName = new Map(offers.map((o) => [o.id, ar ? o.titleAr : o.titleEn || o.titleAr]));
  const branchName = new Map(branches.map((b) => [b.id, ar ? b.nameAr : b.nameEn]));
  const departmentName = new Map(departments.map((d) => [d.id, ar ? d.nameAr : d.nameEn]));
  const doctorName = new Map(doctors.map((d) => [d.id, ar ? d.nameAr : d.nameEn]));

  const statusLabels: Record<BookingStatus, string> = {
    new: a.statusNew,
    no_answer: a.statusNoAnswer,
    contacted: a.statusContacted,
    callback: a.statusCallback,
    booked: a.statusBooked,
    cancelled: a.statusCancelled,
  };
  const sourceLabels: Record<string, string> = {
    home: a.sourceHome,
    contact: a.sourceContact,
    doctor: a.sourceDoctor,
    doctors: a.sourceDoctors,
    departments: a.sourceDepartments,
    offers: a.sourceOffers,
    about: a.sourceAbout,
    identity: a.sourceIdentity,
  };

  const list: BoardBooking[] = bookings.map((b) => ({
    id: b.id,
    createdAt: b.createdAt,
    name: b.name,
    phone: b.phone,
    departmentId: b.departmentId,
    department: departmentName.get(b.departmentId) ?? a.anyDepartment,
    doctor: b.doctorId ? doctorName.get(b.doctorId) : undefined,
    branchId: b.branchId,
    branch: b.branchId ? branchName.get(b.branchId) : undefined,
    // From an offer's page: "Offer: <its name>".
    source: b.offerId
      ? `${a.sourceOffer}: ${offerName.get(b.offerId) ?? b.offerId}`
      : b.source
        ? sourceLabels[b.source] ?? b.source
        : undefined,
    status: b.status,
    note: b.note,
    agent: b.agent,
    extension: b.extension,
    updatedAt: b.updatedAt,
    history: b.history ?? [],
  }));

  const labels: BoardLabels = {
    statuses: statusLabels,
    all: a.allRequests,
    search: a.searchBookings,
    allDepartments: a.allDepartments,
    department: a.department,
    periodAll: a.periodAll,
    periodToday: a.periodToday,
    periodWeek: a.periodWeek,
    periodYesterday: a.periodYesterday,
    periodMonth: a.periodMonth,
    periodLastMonth: a.periodLastMonth,
    periodCustom: a.periodCustom,
    dateFrom: a.dateFrom,
    dateTo: a.dateTo,
    agentName: a.agentName,
    agentPlaceholder: a.agentPlaceholder,
    note: a.bookingNote,
    notePlaceholder: a.bookingNotePlaceholder,
    save: a.saveStatus,
    saved: a.savedStatus,
    saveFailed: a.saveFailed,
    empty: a.noBookings,
    noMatches: a.noBookingMatches,
    receivedAt: a.receivedAt,
    updatedBy: a.updatedBy,
    history: a.statusHistory,
    fromPage: a.fromPage,
    doctor: a.bookingDoctor,
    refresh: a.refreshNow,
    autoRefresh: a.autoRefresh,
    call: a.callAction,
    whatsapp: a.whatsappAction,
    copy: a.copyLink,
    copied: a.copied,
    results: a.bookingResults,
    newLabel: a.newRequests,
    colTime: a.bookingColTime,
    colName: a.bookingColName,
    colPhone: a.bookingColPhone,
    colStatus: a.bookingColStatus,
    colExtension: a.bookingColExtension,
    allBranches: a.allBranches,
    allExtensions: a.allExtensions,
    extensionShort: a.extensionShort,
    colActions: a.bookingColActions,
  };

  const reassignLabels: BulkReassignLabels = {
    title: a.reassignTitle,
    hint: a.reassignHint,
    doctor: a.bookingDoctor,
    anyDoctor: a.anyDoctor,
    from: a.reassignFrom,
    anyExtension: a.anyExtension,
    branch: a.reassignBranch,
    allBranches: a.allBranches,
    to: a.reassignTo,
    openOnly: a.reassignOpenOnly,
    button: a.reassignButton,
    confirm: a.reassignConfirm,
    needFilter: a.reassignNeedFilter,
    done: a.reassignDone,
    failed: a.saveFailed,
  };

  return {
    dict,
    bookings: list,
    doctors: doctors
      .map((d) => ({ id: d.id, name: ar ? d.nameAr : d.nameEn }))
      .sort((x, y) => x.name.localeCompare(y.name, locale)),
    reassignLabels,
    departments: departments.map((d) => ({ id: d.id, name: ar ? d.nameAr : d.nameEn })),
    extensions: BOOKING_EXTENSIONS,
    branches: branches.filter((b) => b.active).map((b) => ({ id: b.id, name: ar ? b.nameAr : b.nameEn })),
    labels,
  };
}
