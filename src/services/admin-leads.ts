import "server-only";
import { Types } from "mongoose";
import {
  canTransition,
  ENQUIRY_TRANSITIONS,
  TEST_DRIVE_TRANSITIONS,
  type CarStatus,
  type EnquiryStatus,
  type TestDriveStatus,
} from "@/config/constants";
import { connectToDatabase } from "@/lib/db";
import { addDays, zonedTimeToUtc } from "@/lib/test-drive-slots";
import { Car, Enquiry, TestDriveRequest } from "@/models";
import type { PaginationMeta } from "@/types/api";
import type {
  EnquiryListQuery,
  EnquiryUpdate,
  TestDriveListQuery,
  TestDriveUpdate,
} from "@/validations/admin-leads";
import { normalizePhone } from "@/validations/common";
import { toHistory, type HistoryEntry } from "./status-history";

/**
 * Admin enquiry and test-drive queues (SRS 5.11, FR-CRM-001 to 010, FR-ADM-012, BR-006).
 * Updates carry the updatedAt value the administrator loaded (409 when stale), status
 * changes follow SRS 8.4.2 / 8.4.3 only and each one is appended to the record's history.
 */

export const LEAD_PAGE_SIZE = 25;

export const STALE_MESSAGE =
  "This record was changed by someone else since you opened it. Reload to see the latest version.";

export type LeadResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "not-found" }
  | { kind: "conflict"; message: string }
  | { kind: "invalid"; message: string; fields?: Record<string, string> }
  /** FR-CRM-009: the administrator must confirm again after seeing the overlap. */
  | { kind: "needs-confirmation"; message: string; overlaps: OverlappingDrive[] };

export type LinkedCar =
  | { kind: "live"; id: string; title: string; slug: string; status: CarStatus }
  | { kind: "snapshot"; title: string; slug: string; price?: number }
  | null;

type Snapshot = { title: string; slug: string; price?: number | null };

type Regional = { timezone: string; defaultCountry: string };

const validId = (id: string) => Types.ObjectId.isValid(id) && String(new Types.ObjectId(id)) === id;

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Name, email or phone. A phone typed in local format also matches its E.164 form. */
function searchFilter(q: string, fields: string[], defaultCountry: string) {
  if (!q) return {};
  const pattern = new RegExp(escapeRegex(q), "i");
  const or: Record<string, unknown>[] = fields.map((f) => ({ [f]: pattern }));
  const phone = /\d/.test(q) ? normalizePhone(q, defaultCountry) : null;
  if (phone) or.push({ phone });
  // Digits match anywhere in the stored E.164 number; a national trunk "0" is dropped,
  // so "0300 12" finds +9230012…
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length >= 3) or.push({ phone: new RegExp(digits) });
  return { $or: or };
}

/** Calendar dates in the business timezone to a UTC range; `to` includes the whole day. */
function dateRange(from: string | undefined, to: string | undefined, timeZone: string) {
  const range: Record<string, Date> = {};
  if (from) range.$gte = zonedTimeToUtc(from, 0, timeZone);
  if (to) range.$lt = zonedTimeToUtc(addDays(to, 1), 0, timeZone);
  return Object.keys(range).length ? range : undefined;
}

function pageOf(total: number, requested: number, pageSize: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { page: Math.min(requested, totalPages), pageSize, total, totalPages };
}

async function liveCars(ids: Array<Types.ObjectId | undefined | null>) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map<string, { title: string; slug: string; status: CarStatus }>();
  const cars = await Car.find({ _id: { $in: unique } }, { title: 1, slug: 1, status: 1 }).lean<
    Array<{ _id: Types.ObjectId; title: string; slug: string; status: CarStatus }>
  >();
  return new Map(cars.map((c) => [c._id.toString(), c]));
}

/** FR-CRM-004: the live listing if it still exists, otherwise the snapshot. */
async function linkedCar(
  carId?: Types.ObjectId | null,
  snapshot?: Snapshot | null,
): Promise<LinkedCar> {
  if (carId) {
    const live = (await liveCars([carId])).get(carId.toString());
    if (live) {
      return {
        kind: "live",
        id: carId.toString(),
        title: live.title,
        slug: live.slug,
        status: live.status,
      };
    }
  }
  if (!snapshot) return null;
  return {
    kind: "snapshot",
    title: snapshot.title,
    slug: snapshot.slug,
    ...(typeof snapshot.price === "number" && { price: snapshot.price }),
  };
}

// ---------------------------------------------------------------------------
// Enquiries
// ---------------------------------------------------------------------------

export type EnquiryRow = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  type: "vehicle" | "general";
  carTitle?: string;
  status: EnquiryStatus;
  hasNote: boolean;
  createdAt: string;
};

export type EnquiryDetail = Omit<EnquiryRow, "hasNote" | "carTitle"> & {
  message: string;
  source: string;
  consentAt?: string;
  adminNote?: string;
  car: LinkedCar;
  statusHistory: HistoryEntry[];
  updatedAt: string;
};

type LeanEnquiry = {
  _id: Types.ObjectId;
  type: "vehicle" | "general";
  carId?: Types.ObjectId | null;
  carSnapshot?: Snapshot | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  message: string;
  source: string;
  consentAt?: Date | null;
  status: EnquiryStatus;
  adminNote?: string | null;
  statusHistory?: Parameters<typeof toHistory>[0];
  createdAt: Date;
  updatedAt: Date;
};

/** FR-CRM-001, 002: newest first; filter by status, type and received date; search contacts. */
export async function listEnquiries(
  query: EnquiryListQuery,
  regional: Regional,
  pageSize = LEAD_PAGE_SIZE,
): Promise<{ items: EnquiryRow[]; meta: PaginationMeta; counts: Record<string, number> }> {
  await connectToDatabase();
  const filter: Record<string, unknown> = {
    ...searchFilter(query.q, ["name", "email", "phone"], regional.defaultCountry),
  };
  if (query.status !== "all") filter.status = query.status;
  if (query.type !== "all") filter.type = query.type;
  const created = dateRange(query.from, query.to, regional.timezone);
  if (created) filter.createdAt = created;

  const [total, countRows] = await Promise.all([
    Enquiry.countDocuments(filter),
    Enquiry.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const meta = pageOf(total, query.page, pageSize);
  const docs = await Enquiry.find(filter, {
    name: 1,
    email: 1,
    phone: 1,
    type: 1,
    carSnapshot: 1,
    status: 1,
    adminNote: 1,
    createdAt: 1,
  })
    .sort({ createdAt: -1, _id: -1 })
    .skip((meta.page - 1) * pageSize)
    .limit(pageSize)
    .lean<LeanEnquiry[]>();

  return {
    items: docs.map((d) => ({
      id: d._id.toString(),
      name: d.name,
      ...(d.email && { email: d.email }),
      ...(d.phone && { phone: d.phone }),
      type: d.type,
      ...(d.carSnapshot && { carTitle: d.carSnapshot.title }),
      status: d.status,
      hasNote: Boolean(d.adminNote),
      createdAt: d.createdAt.toISOString(),
    })),
    meta,
    counts: Object.fromEntries(countRows.map((r) => [r._id, r.n])),
  };
}

export async function getEnquiry(id: string): Promise<EnquiryDetail | null> {
  if (!validId(id)) return null;
  await connectToDatabase();
  const d = await Enquiry.findById(id).lean<LeanEnquiry>();
  if (!d) return null;
  return {
    id: d._id.toString(),
    name: d.name,
    ...(d.email && { email: d.email }),
    ...(d.phone && { phone: d.phone }),
    type: d.type,
    status: d.status,
    message: d.message,
    source: d.source,
    ...(d.consentAt && { consentAt: d.consentAt.toISOString() }),
    ...(d.adminNote && { adminNote: d.adminNote }),
    car: await linkedCar(d.carId, d.carSnapshot),
    statusHistory: await toHistory(d.statusHistory),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/** Status change and/or note, shared by both lead types. */
function leadUpdate<S extends string>(
  current: { status: S; updatedAt: Date },
  input: { status?: S; note?: string; adminNote?: string | null; expectedUpdatedAt: string },
  transitions: Record<S, readonly S[]>,
  adminId: string,
  now: Date,
): { update: Record<string, unknown>; changed: S | null } | { error: LeadResult<never> } {
  if (current.updatedAt.getTime() !== new Date(input.expectedUpdatedAt).getTime()) {
    return { error: { kind: "conflict", message: STALE_MESSAGE } };
  }
  const update: Record<string, unknown> = {};
  let changed: S | null = null;
  if (input.status !== undefined && input.status !== current.status) {
    if (!canTransition(transitions, current.status, input.status)) {
      return {
        error: {
          kind: "conflict",
          message: `The status can't change from ${current.status} to ${input.status}.`,
        },
      };
    }
    changed = input.status;
    update.$set = { status: input.status };
    update.$push = {
      statusHistory: {
        from: current.status,
        to: input.status,
        changedBy: adminId,
        changedAt: now,
        ...(input.note && { note: input.note }),
      },
    };
  }
  if (input.adminNote !== undefined) {
    if (input.adminNote) update.$set = { ...(update.$set as object), adminNote: input.adminNote };
    else update.$unset = { adminNote: 1 };
  }
  return { update, changed };
}

/** FR-CRM-003, 007. */
export async function updateEnquiry(
  id: string,
  input: EnquiryUpdate,
  adminId: string,
  now = new Date(),
): Promise<LeadResult<{ enquiry: EnquiryDetail; changedTo: EnquiryStatus | null }>> {
  if (!validId(id)) return { kind: "not-found" };
  await connectToDatabase();
  const current = await Enquiry.findById(id, { status: 1, updatedAt: 1 }).lean<LeanEnquiry>();
  if (!current) return { kind: "not-found" };

  const plan = leadUpdate(current, input, ENQUIRY_TRANSITIONS, adminId, now);
  if ("error" in plan) return plan.error;
  if (Object.keys(plan.update).length) {
    const saved = await Enquiry.findOneAndUpdate(
      { _id: id, updatedAt: current.updatedAt },
      plan.update,
      { runValidators: true, lean: true },
    );
    if (!saved) return { kind: "conflict", message: STALE_MESSAGE };
  }
  return { kind: "ok", value: { enquiry: (await getEnquiry(id))!, changedTo: plan.changed } };
}

/** FR-CRM-010: permanent deletion, for data-deletion requests. */
export async function deleteEnquiry(id: string): Promise<boolean> {
  if (!validId(id)) return false;
  await connectToDatabase();
  return (await Enquiry.deleteOne({ _id: id })).deletedCount === 1;
}

// ---------------------------------------------------------------------------
// Test-drive requests
// ---------------------------------------------------------------------------

export const OPEN_STATUSES: TestDriveStatus[] = ["Pending", "Confirmed"];

export type TestDriveRow = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  carTitle: string;
  requestedAt: string;
  timezone: string;
  status: TestDriveStatus;
  /** The car's current status, or "Deleted". */
  carStatus: CarStatus | "Deleted";
  /** FR-ADM-012: still open, but the car is no longer Available. */
  flagged: boolean;
  createdAt: string;
};

export type OverlappingDrive = { id: string; name: string; requestedAt: string };

export type TestDriveDetail = Omit<TestDriveRow, "carTitle" | "carStatus"> & {
  consentAt?: string;
  source?: string;
  adminNote?: string;
  car: LinkedCar;
  /** Other Confirmed requests for the same car with an overlapping slot (FR-CRM-009). */
  overlaps: OverlappingDrive[];
  slotMinutes: number;
  statusHistory: HistoryEntry[];
  updatedAt: string;
};

type LeanTestDrive = {
  _id: Types.ObjectId;
  carId: Types.ObjectId;
  carSnapshot: Snapshot;
  name: string;
  phone: string;
  email?: string | null;
  requestedAt: Date;
  timezone: string;
  consentAt?: Date | null;
  source?: string | null;
  status: TestDriveStatus;
  adminNote?: string | null;
  statusHistory?: Parameters<typeof toHistory>[0];
  createdAt: Date;
  updatedAt: Date;
};

const isOpen = (status: TestDriveStatus) => OPEN_STATUSES.includes(status);

/** FR-CRM-005: filter by status and requested date, search by name or phone. */
export async function listTestDrives(
  query: TestDriveListQuery,
  regional: Regional,
  pageSize = LEAD_PAGE_SIZE,
): Promise<{ items: TestDriveRow[]; meta: PaginationMeta; counts: Record<string, number> }> {
  await connectToDatabase();
  const filter: Record<string, unknown> = {
    ...searchFilter(query.q, ["name", "phone"], regional.defaultCountry),
  };
  if (query.status === "open") filter.status = { $in: OPEN_STATUSES };
  else if (query.status !== "all") filter.status = query.status;
  const requested = dateRange(query.from, query.to, regional.timezone);
  if (requested) filter.requestedAt = requested;

  // Open queues read in appointment order; everything else newest first.
  const upcoming = ["open", "Pending", "Confirmed"].includes(query.status);
  const [total, countRows] = await Promise.all([
    TestDriveRequest.countDocuments(filter),
    TestDriveRequest.aggregate<{ _id: string; n: number }>([
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const meta = pageOf(total, query.page, pageSize);
  const docs = await TestDriveRequest.find(filter, { statusHistory: 0, adminNote: 0 })
    .sort(upcoming ? { requestedAt: 1, _id: 1 } : { createdAt: -1, _id: -1 })
    .skip((meta.page - 1) * pageSize)
    .limit(pageSize)
    .lean<LeanTestDrive[]>();
  const cars = await liveCars(docs.map((d) => d.carId));

  return {
    items: docs.map((d) => {
      const carStatus = cars.get(d.carId.toString())?.status ?? "Deleted";
      return {
        id: d._id.toString(),
        name: d.name,
        phone: d.phone,
        ...(d.email && { email: d.email }),
        carTitle: d.carSnapshot.title,
        requestedAt: d.requestedAt.toISOString(),
        timezone: d.timezone,
        status: d.status,
        carStatus,
        flagged: isOpen(d.status) && carStatus !== "Available",
        createdAt: d.createdAt.toISOString(),
      };
    }),
    meta,
    counts: Object.fromEntries(countRows.map((r) => [r._id, r.n])),
  };
}

/** Confirmed requests for the same car whose slot overlaps this one. */
async function findOverlaps(
  drive: Pick<LeanTestDrive, "_id" | "carId" | "requestedAt">,
  slotMinutes: number,
): Promise<OverlappingDrive[]> {
  const span = slotMinutes * 60_000;
  const others = await TestDriveRequest.find(
    {
      _id: { $ne: drive._id },
      carId: drive.carId,
      status: "Confirmed",
      requestedAt: {
        $gt: new Date(drive.requestedAt.getTime() - span),
        $lt: new Date(drive.requestedAt.getTime() + span),
      },
    },
    { name: 1, requestedAt: 1 },
  )
    .sort({ requestedAt: 1 })
    .lean<Array<{ _id: Types.ObjectId; name: string; requestedAt: Date }>>();
  return others.map((o) => ({
    id: o._id.toString(),
    name: o.name,
    requestedAt: o.requestedAt.toISOString(),
  }));
}

export async function getTestDrive(
  id: string,
  slotMinutes: number,
): Promise<TestDriveDetail | null> {
  if (!validId(id)) return null;
  await connectToDatabase();
  const d = await TestDriveRequest.findById(id).lean<LeanTestDrive>();
  if (!d) return null;
  const car = await linkedCar(d.carId, d.carSnapshot);
  const carStatus = car?.kind === "live" ? car.status : "Deleted";
  return {
    id: d._id.toString(),
    name: d.name,
    phone: d.phone,
    ...(d.email && { email: d.email }),
    requestedAt: d.requestedAt.toISOString(),
    timezone: d.timezone,
    status: d.status,
    flagged: isOpen(d.status) && carStatus !== "Available",
    ...(d.consentAt && { consentAt: d.consentAt.toISOString() }),
    ...(d.source && { source: d.source }),
    ...(d.adminNote && { adminNote: d.adminNote }),
    car,
    overlaps:
      d.status === "Pending" || d.status === "Confirmed" ? await findOverlaps(d, slotMinutes) : [],
    slotMinutes,
    statusHistory: await toHistory(d.statusHistory),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/**
 * FR-CRM-006, 008, 009, BR-006. Completed only after the slot has started. Confirming
 * over another Confirmed request for the same car needs `confirmOverlap`.
 */
export async function updateTestDrive(
  id: string,
  input: TestDriveUpdate,
  adminId: string,
  { slotMinutes, now = new Date() }: { slotMinutes: number; now?: Date },
): Promise<
  LeadResult<{
    testDrive: TestDriveDetail;
    changedTo: TestDriveStatus | null;
    overlaps: OverlappingDrive[];
  }>
> {
  if (!validId(id)) return { kind: "not-found" };
  await connectToDatabase();
  const current = await TestDriveRequest.findById(id, {
    status: 1,
    updatedAt: 1,
    carId: 1,
    requestedAt: 1,
  }).lean<LeanTestDrive>();
  if (!current) return { kind: "not-found" };

  const plan = leadUpdate(current, input, TEST_DRIVE_TRANSITIONS, adminId, now);
  if ("error" in plan) return plan.error;

  if (plan.changed === "Completed" && now < current.requestedAt) {
    return {
      kind: "invalid",
      message: "A test drive can be marked completed only after its start time.",
      fields: { status: "Not yet started" },
    };
  }

  let overlaps: OverlappingDrive[] = [];
  if (plan.changed === "Confirmed") {
    overlaps = await findOverlaps(current, slotMinutes);
    if (overlaps.length && !input.confirmOverlap) {
      return {
        kind: "needs-confirmation",
        message: `Another confirmed test drive for this car overlaps this time (${overlaps
          .map((o) => o.name)
          .join(", ")}). Confirm anyway?`,
        overlaps,
      };
    }
  }

  if (Object.keys(plan.update).length) {
    const saved = await TestDriveRequest.findOneAndUpdate(
      { _id: id, updatedAt: current.updatedAt },
      plan.update,
      { runValidators: true, lean: true },
    );
    if (!saved) return { kind: "conflict", message: STALE_MESSAGE };
  }
  return {
    kind: "ok",
    value: {
      testDrive: (await getTestDrive(id, slotMinutes))!,
      changedTo: plan.changed,
      overlaps,
    },
  };
}

/** FR-CRM-010. */
export async function deleteTestDrive(id: string): Promise<boolean> {
  if (!validId(id)) return false;
  await connectToDatabase();
  return (await TestDriveRequest.deleteOne({ _id: id })).deletedCount === 1;
}
