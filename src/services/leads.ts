import "server-only";
import { createHash } from "node:crypto";
import { Types, type Model } from "mongoose";
import { DUPLICATE_SUBMISSION_WINDOW_SECONDS, publicStatuses } from "@/config/constants";
import { isValidSlot } from "@/lib/test-drive-slots";
import { Car, Enquiry, TestDriveRequest } from "@/models";
import type { EnquiryInput, TestDriveInput, TestDriveSource } from "@/validations/lead";
import type { SiteSettings } from "@/validations/site-settings";

/**
 * Public lead creation (FR-ENQ-001 to 010, FR-TD-001 to 009, BR-007 to 009). Input is
 * already validated by the Zod schemas; these functions apply the rules that need the
 * database: car eligibility read fresh at submission time, the slot policy and
 * duplicate detection. Spam checks and rate limiting happen before they are called.
 */

export type CarSnapshot = { title: string; slug: string; price?: number };

export type LeadResult =
  | { kind: "created"; id: string; duplicate: boolean; carSnapshot?: CarSnapshot }
  | { kind: "rejected"; field: string; message: string };

const duplicateSince = (now: Date) =>
  new Date(now.getTime() - DUPLICATE_SUBMISSION_WINDOW_SECONDS * 1000);

/** Hash of what makes two submissions the same, and the duplicate window they fall in. */
export function submissionKey(parts: unknown[], now: Date) {
  return {
    submissionKey: createHash("sha256").update(JSON.stringify(parts)).digest("base64url"),
    submissionWindow: Math.floor(now.getTime() / (DUPLICATE_SUBMISSION_WINDOW_SECONDS * 1000)),
  };
}

/**
 * Inserts the lead unless an identical one is being saved at the same moment: the unique
 * submission-key index refuses the second insert, which then returns the first record.
 */
async function insertOnce<T>(
  model: Model<T>,
  doc: Record<string, unknown>,
  key: ReturnType<typeof submissionKey>,
): Promise<{ id: string; duplicate: boolean }> {
  try {
    const created = await new model({ ...doc, ...key }).save();
    return { id: String(created._id), duplicate: false };
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const original = await model.findOne(key, { _id: 1 }).lean<{ _id: Types.ObjectId }>();
    if (!original) throw error;
    return { id: String(original._id), duplicate: true };
  }
}

/** Reads the car as it is right now (never cached) and snapshots its public details. */
async function currentCar(carId: string) {
  const car = await Car.findById(carId, { title: 1, slug: 1, price: 1, status: 1 }).lean<{
    _id: Types.ObjectId;
    title: string;
    slug: string;
    price?: number | null;
    status: string;
  }>();
  if (!car) return null;
  const snapshot: CarSnapshot = {
    title: car.title,
    slug: car.slug,
    ...(typeof car.price === "number" && { price: car.price }),
  };
  return { status: car.status, snapshot };
}

export async function createEnquiry(
  input: EnquiryInput,
  settings: SiteSettings,
  now: Date,
): Promise<LeadResult> {
  let carSnapshot: CarSnapshot | undefined;
  if (input.type === "vehicle") {
    const car = await currentCar(input.carId!);
    // BR-009: Available, Reserved, and Sold only while Sold listings are shown.
    const allowed = publicStatuses(settings.inventory.showSoldListings) as string[];
    if (!car || !allowed.includes(car.status)) {
      return {
        kind: "rejected",
        field: "carId",
        message: "This vehicle is no longer available for enquiries.",
      };
    }
    carSnapshot = car.snapshot;
  }

  const email = input.email || undefined;
  const phone = input.phone || undefined;

  // FR-ENQ-009: the same contact and message within the window returns the original record.
  const existing = await Enquiry.findOne(
    {
      type: input.type,
      carId: input.carId ? new Types.ObjectId(input.carId) : { $exists: false },
      email: email ?? { $exists: false },
      phone: phone ?? { $exists: false },
      message: input.message,
      createdAt: { $gte: duplicateSince(now) },
    },
    { _id: 1 },
  ).lean();
  if (existing) return { kind: "created", id: String(existing._id), duplicate: true, carSnapshot };

  const saved = await insertOnce(
    Enquiry,
    {
      type: input.type,
      ...(input.carId && { carId: input.carId, carSnapshot }),
      source: input.source,
      name: input.name,
      ...(email && { email }),
      ...(phone && { phone }),
      message: input.message,
      ...(input.consent && { consentAt: now }),
      status: "New",
      statusHistory: [{ from: null, to: "New", changedBy: null, changedAt: now }],
    },
    submissionKey(
      ["enquiry", input.type, input.carId ?? null, email ?? null, phone ?? null, input.message],
      now,
    ),
  );
  return { kind: "created", ...saved, carSnapshot };
}

export async function createTestDriveRequest(
  input: TestDriveInput,
  settings: SiteSettings,
  now: Date,
  source: TestDriveSource = "website",
): Promise<LeadResult & { timezone?: string }> {
  const { timezone } = settings.regional;

  // BR-008: a future slot that the policy offers, in the business timezone.
  if (!isValidSlot(input.requestedAt, settings.testDrivePolicy, timezone, now)) {
    return {
      kind: "rejected",
      field: "requestedAt",
      message: "That time is no longer available. Please choose another slot.",
    };
  }

  // BR-007, FR-TD-007: re-checked now, even if the page was opened while it was Available.
  const car = await currentCar(input.carId);
  if (!car || car.status !== "Available") {
    return {
      kind: "rejected",
      field: "carId",
      message: "Test drives are no longer available for this vehicle.",
    };
  }

  const email = input.email || undefined;
  const existing = await TestDriveRequest.findOne(
    {
      carId: new Types.ObjectId(input.carId),
      phone: input.phone,
      requestedAt: input.requestedAt,
      createdAt: { $gte: duplicateSince(now) },
    },
    { _id: 1 },
  ).lean();
  if (existing) {
    return {
      kind: "created",
      id: String(existing._id),
      duplicate: true,
      carSnapshot: car.snapshot,
      timezone,
    };
  }

  const saved = await insertOnce(
    TestDriveRequest,
    {
      carId: input.carId,
      carSnapshot: car.snapshot,
      name: input.name,
      phone: input.phone,
      ...(email && { email }),
      requestedAt: input.requestedAt,
      timezone,
      ...(input.consent && { consentAt: now }),
      source,
      status: "Pending",
      statusHistory: [{ from: null, to: "Pending", changedBy: null, changedAt: now }],
    },
    submissionKey(
      ["test-drive", input.carId, input.phone, new Date(input.requestedAt).toISOString()],
      now,
    ),
  );
  return { kind: "created", ...saved, carSnapshot: car.snapshot, timezone };
}

/** For the slots endpoint: only Available cars offer test drives (FR-TD-001). */
export async function isCarAvailableForTestDrive(carId: string): Promise<boolean> {
  const car = await currentCar(carId);
  return car?.status === "Available";
}
