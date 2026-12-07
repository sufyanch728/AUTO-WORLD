import "server-only";
import { Types, type UpdateQuery } from "mongoose";
import {
  canTransition,
  CAR_STATUSES,
  CAR_TRANSITIONS,
  type CarStatus,
  type TestDriveStatus,
} from "@/config/constants";
import { imageProblem, type ImageLookup } from "@/lib/cloudinary";
import { connectToDatabase } from "@/lib/db";
import { generateCarSlug } from "@/lib/slug";
import { AdminUser, Car, Enquiry, TestDriveRequest, type CarDoc } from "@/models";
import type { PaginationMeta } from "@/types/api";
import {
  getPublicationIssues,
  requiresPublicationChecks,
  type AdminCarInput,
  type AdminCarListQuery,
  type AdminCarUpdate,
  type CarImageRef,
  type CarStatusChange,
  type PublicationIssue,
} from "@/validations/car";
import {
  DETAIL_FIELDS,
  toPublicDetail,
  type DetailSource,
  type PublicCarDetail,
} from "./car-detail";

/**
 * Admin inventory (SRS 5.10, FR-ADM-003 to 014, BR-001, 003, 011, 016, 017). Every write
 * runs only after requireAdmin/requireAdminApi. Edits and status changes carry the
 * updatedAt value the administrator loaded; a stale value is a conflict (FR-ADM-014).
 * Public pages are revalidated by the caller.
 */

export const ADMIN_CAR_PAGE_SIZE = 20;

/** Open test-drive requests: still waiting for, or holding, a slot (FR-ADM-012, BR-018). */
export const OPEN_TEST_DRIVE_STATUSES: TestDriveStatus[] = ["Pending", "Confirmed"];

export const CONFLICT_MESSAGE =
  "This listing was changed by someone else since you opened it. Reload to see the latest version.";

export type AdminCarImage = {
  publicId: string;
  url: string;
  width?: number;
  height?: number;
  format?: string;
  alt: string;
  order: number;
  isPrimary: boolean;
};

export type AdminStatusChange = {
  from: CarStatus | null;
  to: CarStatus;
  changedAt: string;
  changedBy: string | null;
  note?: string;
};

export type AdminCar = {
  id: string;
  slug: string;
  previousSlugs: string[];
  stockNumber?: string;
  title: string;
  brand?: string;
  model?: string;
  year?: number;
  condition?: string;
  price?: number;
  mileage?: number;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  engineCapacityCc?: number;
  engine?: string;
  drivetrain?: string;
  exteriorColour?: string;
  seats?: number;
  description?: string;
  features: string[];
  images: AdminCarImage[];
  status: CarStatus;
  featured: boolean;
  featuredOrder?: number;
  seo: { metaTitle?: string; metaDescription?: string };
  publishedAt?: string;
  statusHistory: AdminStatusChange[];
  createdAt: string;
  updatedAt: string;
};

export type AdminCarRow = {
  id: string;
  title: string;
  slug: string;
  stockNumber?: string;
  status: CarStatus;
  price?: number;
  featured: boolean;
  image: { url: string; alt: string } | null;
  updatedAt: string;
};

export type ServiceResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "not-found" }
  | { kind: "conflict"; message: string; fields?: Record<string, string> }
  | {
      kind: "invalid";
      message: string;
      fields?: Record<string, string>;
      issues?: PublicationIssue[];
      /** Uploads that were rejected and should be deleted from Cloudinary. */
      discard?: string[];
    };

type LeanImage = {
  publicId: string;
  url: string;
  width?: number | null;
  height?: number | null;
  format?: string | null;
  alt?: string | null;
  order: number;
  isPrimary?: boolean | null;
};

type LeanCar = Omit<CarDoc, "images"> & {
  images?: LeanImage[];
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

const OPTIONAL_FIELDS = [
  "stockNumber",
  "brand",
  "model",
  "year",
  "condition",
  "price",
  "mileage",
  "fuelType",
  "transmission",
  "bodyType",
  "engineCapacityCc",
  "engine",
  "drivetrain",
  "exteriorColour",
  "seats",
  "description",
  "featuredOrder",
] as const;

const orUndefined = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

function toAdminCar(doc: LeanCar, names: Map<string, string> = new Map()): AdminCar {
  const images = [...(doc.images ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((i) => ({
      publicId: i.publicId,
      url: i.url,
      width: orUndefined(i.width),
      height: orUndefined(i.height),
      format: orUndefined(i.format),
      alt: i.alt ?? "",
      order: i.order,
      isPrimary: Boolean(i.isPrimary),
    }));
  const optional = Object.fromEntries(
    OPTIONAL_FIELDS.map((f) => [f, orUndefined(doc[f] as unknown)]),
  ) as Pick<AdminCar, (typeof OPTIONAL_FIELDS)[number]>;
  return {
    ...optional,
    id: doc._id.toString(),
    slug: doc.slug,
    previousSlugs: [...(doc.previousSlugs ?? [])],
    title: doc.title,
    features: [...(doc.features ?? [])],
    images,
    status: doc.status as CarStatus,
    featured: Boolean(doc.featured),
    seo: {
      metaTitle: orUndefined(doc.seo?.metaTitle),
      metaDescription: orUndefined(doc.seo?.metaDescription),
    },
    publishedAt: doc.publishedAt?.toISOString(),
    statusHistory: (doc.statusHistory ?? []).map((h) => ({
      from: (h.from ?? null) as CarStatus | null,
      to: h.to as CarStatus,
      changedAt: h.changedAt.toISOString(),
      changedBy: h.changedBy ? (names.get(h.changedBy.toString()) ?? "Former administrator") : null,
      note: orUndefined(h.note),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function withHistoryNames(doc: LeanCar): Promise<AdminCar> {
  const ids = [
    ...new Set((doc.statusHistory ?? []).flatMap((h) => (h.changedBy ? [h.changedBy] : []))),
  ];
  const admins = ids.length
    ? await AdminUser.find({ _id: { $in: ids } }, { name: 1 }).lean<
        Array<{ _id: Types.ObjectId; name: string }>
      >()
    : [];
  return toAdminCar(doc, new Map(admins.map((a) => [a._id.toString(), a.name])));
}

const validId = (id: string) => Types.ObjectId.isValid(id) && String(new Types.ObjectId(id)) === id;

async function findCar(id: string): Promise<LeanCar | null> {
  if (!validId(id)) return null;
  await connectToDatabase();
  return Car.findById(id).lean<LeanCar>();
}

/** Any listing, including Draft and Archived (GET /api/admin/cars/{id}). */
export async function getAdminCar(id: string): Promise<AdminCar | null> {
  const doc = await findCar(id);
  return doc ? withHistoryNames(doc) : null;
}

/** A listing in its public form whatever its status, for the admin preview (FR-ADM-011). */
export async function getCarPreview(id: string): Promise<PublicCarDetail | null> {
  if (!validId(id)) return null;
  await connectToDatabase();
  const doc = await Car.findById(id, DETAIL_FIELDS).lean<DetailSource>();
  return doc ? toPublicDetail(doc) : null;
}

export async function countOpenTestDrives(carId: string): Promise<number> {
  if (!validId(carId)) return 0;
  await connectToDatabase();
  return TestDriveRequest.countDocuments({ carId, status: { $in: OPEN_TEST_DRIVE_STATUSES } });
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** FR-ADM-013: search by title or stock number, filter by status, newest change first. */
export async function listAdminCars(
  query: AdminCarListQuery,
  pageSize = ADMIN_CAR_PAGE_SIZE,
): Promise<{ items: AdminCarRow[]; meta: PaginationMeta; counts: Record<CarStatus, number> }> {
  await connectToDatabase();
  const filter: Record<string, unknown> = {};
  if (query.status !== "all") filter.status = query.status;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ title: pattern }, { stockNumber: pattern }];
  }

  const [total, countRows] = await Promise.all([
    Car.countDocuments(filter),
    Car.aggregate<{ _id: CarStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(query.page, totalPages);
  const docs = await Car.find(filter, {
    title: 1,
    slug: 1,
    stockNumber: 1,
    status: 1,
    price: 1,
    featured: 1,
    images: 1,
    updatedAt: 1,
  })
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean<LeanCar[]>();

  const counts = Object.fromEntries(CAR_STATUSES.map((s) => [s, 0])) as Record<CarStatus, number>;
  for (const row of countRows) counts[row._id] = row.n;

  return {
    items: docs.map((d) => {
      const primary = d.images?.find((i) => i.isPrimary) ?? d.images?.[0];
      return {
        id: d._id.toString(),
        title: d.title,
        slug: d.slug,
        stockNumber: orUndefined(d.stockNumber),
        status: d.status as CarStatus,
        price: orUndefined(d.price),
        featured: Boolean(d.featured),
        image: primary ? { url: primary.url, alt: primary.alt || d.title } : null,
        updatedAt: d.updatedAt.toISOString(),
      };
    }),
    meta: { page, pageSize, total, totalPages },
    counts,
  };
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

type StoredImage = Pick<LeanImage, "publicId" | "url" | "width" | "height" | "format">;

/**
 * Turns the form's image references into stored images. Images already on the listing
 * keep their stored URL and size; new ones must exist in Cloudinary, inside this site's
 * folder, and meet BR-016. Order follows the form; exactly one image is primary.
 */
export async function resolveImages(
  refs: CarImageRef[],
  existing: ReadonlyArray<StoredImage>,
  title: string,
  lookup: ImageLookup | null,
): Promise<{ images: AdminCarImage[] } | { error: string; discard: string[] }> {
  const stored = new Map(existing.map((i) => [i.publicId, i]));
  const fresh = refs.filter((r) => !stored.has(r.publicId)).map((r) => r.publicId);
  if (fresh.length > 0 && !lookup) {
    return { error: "Image uploads are not set up, so new images cannot be added.", discard: [] };
  }

  const found = new Map<string, StoredImage>();
  const discard: string[] = [];
  let error: string | null = null;
  await Promise.all(
    fresh.map(async (publicId) => {
      const image = await lookup!(publicId);
      if (!image) {
        error ??= "An uploaded image could not be found. Please upload it again.";
        return;
      }
      const problem = imageProblem(image);
      if (problem) {
        error ??= problem;
        discard.push(publicId);
        return;
      }
      found.set(publicId, {
        publicId,
        url: image.url,
        width: image.width,
        height: image.height,
        format: image.format.toLowerCase(),
      });
    }),
  );
  if (error) return { error, discard };

  const images = refs.map((ref, order) => {
    const base = stored.get(ref.publicId) ?? found.get(ref.publicId)!;
    return {
      publicId: base.publicId,
      url: base.url,
      ...(base.width && { width: base.width }),
      ...(base.height && { height: base.height }),
      ...(base.format && { format: base.format }),
      alt: ref.alt.trim() || title, // alt defaults to the vehicle title (SRS 8.3.1)
      order,
      isPrimary: ref.isPrimary,
    };
  });
  const primary = Math.max(
    0,
    images.findIndex((i) => i.isPrimary),
  );
  images.forEach((image, index) => (image.isPrimary = index === primary));
  return { images };
}

/** $set / $unset for the editable fields. Null clears an optional field. */
function fieldUpdate(input: AdminCarInput) {
  const set: Record<string, unknown> = {
    title: input.title,
    features: input.features,
    featured: input.featured,
  };
  const unset: Record<string, 1> = {};
  for (const field of OPTIONAL_FIELDS) {
    const value = input[field];
    if (value === null || value === undefined) unset[field] = 1;
    else set[field] = value;
  }
  if (input.fuelType === "Electric") {
    delete set.engineCapacityCc;
    unset.engineCapacityCc = 1;
  }
  const seo = Object.fromEntries(
    Object.entries(input.seo).filter(([, v]) => typeof v === "string" && v !== ""),
  );
  if (Object.keys(seo).length) set.seo = seo;
  else unset.seo = 1;
  return { set, unset };
}

function isDuplicateKey(error: unknown): string | null {
  const e = error as { code?: number; keyPattern?: Record<string, unknown> };
  if (e.code !== 11000) return null;
  return Object.keys(e.keyPattern ?? {})[0] ?? "slug";
}

function duplicateConflict(field: string): ServiceResult<never> {
  return field === "stockNumber"
    ? {
        kind: "conflict",
        message: "Another listing already uses this stock number.",
        fields: { stockNumber: "Already used by another listing" },
      }
    : {
        kind: "conflict",
        message: "Another listing already uses this web address.",
        fields: { slug: "Already used by another listing" },
      };
}

async function stockNumberTaken(stockNumber: string | null | undefined, exceptId?: string) {
  if (!stockNumber) return false;
  return Boolean(await Car.exists({ stockNumber, ...(exceptId && { _id: { $ne: exceptId } }) }));
}

async function slugTaken(slug: string, exceptId?: string) {
  return Boolean(
    await Car.exists({
      $or: [{ slug }, { previousSlugs: slug }],
      ...(exceptId && { _id: { $ne: exceptId } }),
    }),
  );
}

async function uniqueGeneratedSlug(input: AdminCarInput): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateCarSlug({
      brand: input.brand ?? undefined,
      model: input.model ?? undefined,
      year: input.year ?? undefined,
      title: input.title,
    });
    if (!(await slugTaken(slug))) return slug;
  }
  throw new Error("Could not generate a unique slug");
}

/** FR-ADM-003: a new listing always starts as a Draft. */
export async function createCar(
  input: AdminCarInput,
  adminId: string,
  lookup: ImageLookup | null,
): Promise<ServiceResult<AdminCar>> {
  await connectToDatabase();
  if (await stockNumberTaken(input.stockNumber)) return duplicateConflict("stockNumber");
  if (input.slug && (await slugTaken(input.slug))) return duplicateConflict("slug");

  const resolved = await resolveImages(input.images, [], input.title, lookup);
  if ("error" in resolved) {
    return {
      kind: "invalid",
      message: resolved.error,
      fields: { images: resolved.error },
      discard: resolved.discard,
    };
  }

  const { set } = fieldUpdate(input);
  try {
    const created = await Car.create({
      ...set,
      slug: input.slug ?? (await uniqueGeneratedSlug(input)),
      images: resolved.images,
      status: "Draft",
      statusHistory: [{ from: null, to: "Draft", changedBy: adminId, changedAt: new Date() }],
    });
    const doc = await Car.findById(created._id).lean<LeanCar>();
    return { kind: "ok", value: await withHistoryNames(doc!) };
  } catch (error) {
    const field = isDuplicateKey(error);
    if (field) return duplicateConflict(field);
    throw error;
  }
}

/** FR-ADM-004, 006, 008, 014. Returns the images removed from the listing for deletion. */
export async function updateCar(
  id: string,
  input: AdminCarUpdate,
  lookup: ImageLookup | null,
): Promise<ServiceResult<{ car: AdminCar; removedImages: string[] }>> {
  const doc = await findCar(id);
  if (!doc) return { kind: "not-found" };
  if (doc.updatedAt.getTime() !== new Date(input.expectedUpdatedAt).getTime()) {
    return { kind: "conflict", message: CONFLICT_MESSAGE };
  }
  if (await stockNumberTaken(input.stockNumber, id)) return duplicateConflict("stockNumber");

  const { set, unset } = fieldUpdate(input);

  // A changed slug keeps the old one working as a redirect (BR-019).
  const slug = input.slug ?? doc.slug;
  if (slug !== doc.slug) {
    if (await slugTaken(slug, id)) return duplicateConflict("slug");
    set.slug = slug;
    set.previousSlugs = [
      ...new Set([...(doc.previousSlugs ?? []).filter((s) => s !== slug), doc.slug]),
    ];
  }

  const resolved = await resolveImages(input.images, doc.images ?? [], input.title, lookup);
  if ("error" in resolved) {
    return {
      kind: "invalid",
      message: resolved.error,
      fields: { images: resolved.error },
      discard: resolved.discard,
    };
  }
  set.images = resolved.images;

  // A public listing must keep meeting the publication requirements (BR-003).
  const status = doc.status as CarStatus;
  if (requiresPublicationChecks(status)) {
    const merged = { ...doc, ...set } as Record<string, unknown>;
    for (const field of Object.keys(unset)) delete merged[field];
    const issues = getPublicationIssues(merged);
    if (issues.length) {
      return {
        kind: "invalid",
        message: `This listing is ${status}, so it still needs everything required for publishing.`,
        fields: Object.fromEntries(issues.map((i) => [i.field, i.message])),
        issues,
      };
    }
  }

  const update: UpdateQuery<CarDoc> = { $set: set };
  if (Object.keys(unset).length) update.$unset = unset;
  try {
    const saved = await Car.findOneAndUpdate({ _id: id, updatedAt: doc.updatedAt }, update, {
      returnDocument: "after",
      runValidators: true,
      lean: true,
    });
    if (!saved) return { kind: "conflict", message: CONFLICT_MESSAGE };
    const kept = new Set(resolved.images.map((i) => i.publicId));
    return {
      kind: "ok",
      value: {
        car: await withHistoryNames(saved as unknown as LeanCar),
        removedImages: (doc.images ?? []).map((i) => i.publicId).filter((p) => !kept.has(p)),
      },
    };
  } catch (error) {
    const field = isDuplicateKey(error);
    if (field) return duplicateConflict(field);
    throw error;
  }
}

/**
 * FR-ADM-005, 007, 012, BR-017: only the transitions in SRS 8.4.1; public statuses need
 * the publication checks; every change is recorded in status history. When a listing
 * leaves Available its open test-drive requests are counted for the warning, never cancelled.
 */
export async function changeCarStatus(
  id: string,
  change: CarStatusChange,
  adminId: string,
): Promise<ServiceResult<{ car: AdminCar; openTestDrives: number }>> {
  const doc = await findCar(id);
  if (!doc) return { kind: "not-found" };
  if (doc.updatedAt.getTime() !== new Date(change.expectedUpdatedAt).getTime()) {
    return { kind: "conflict", message: CONFLICT_MESSAGE };
  }
  const from = doc.status as CarStatus;
  if (!canTransition(CAR_TRANSITIONS, from, change.to)) {
    return {
      kind: "conflict",
      message: `A ${from} listing cannot be changed to ${change.to}.`,
    };
  }
  if (requiresPublicationChecks(change.to)) {
    const issues = getPublicationIssues(doc);
    if (issues.length) {
      return {
        kind: "invalid",
        message: "This listing can't be published yet. Add the missing details first.",
        issues,
      };
    }
  }

  const now = new Date();
  const set: Record<string, unknown> = { status: change.to };
  if (requiresPublicationChecks(change.to) && !doc.publishedAt) set.publishedAt = now;
  const saved = await Car.findOneAndUpdate(
    { _id: id, updatedAt: doc.updatedAt },
    {
      $set: set,
      $push: {
        statusHistory: {
          from,
          to: change.to,
          changedBy: adminId,
          changedAt: now,
          ...(change.note && { note: change.note }),
        },
      },
    },
    { returnDocument: "after", lean: true },
  );
  if (!saved) return { kind: "conflict", message: CONFLICT_MESSAGE };
  const openTestDrives = from === "Available" ? await countOpenTestDrives(id) : 0;
  return {
    kind: "ok",
    value: { car: await withHistoryNames(saved as unknown as LeanCar), openTestDrives },
  };
}

export type DeleteOutcome =
  { result: "deleted"; images: string[] } | { result: "archived"; alreadyArchived: boolean };

/**
 * FR-ADM-010, BR-011: a listing with linked enquiries or test-drive requests is archived
 * (leads stay readable through their vehicle snapshot); otherwise it is deleted and its
 * images are returned for deletion from Cloudinary.
 */
export async function deleteCar(
  id: string,
  adminId: string,
): Promise<ServiceResult<DeleteOutcome>> {
  const doc = await findCar(id);
  if (!doc) return { kind: "not-found" };

  const linked =
    (await Enquiry.exists({ carId: doc._id })) ||
    (await TestDriveRequest.exists({ carId: doc._id }));
  if (linked) {
    if (doc.status === "Archived") {
      return { kind: "ok", value: { result: "archived", alreadyArchived: true } };
    }
    await Car.updateOne(
      { _id: doc._id },
      {
        $set: { status: "Archived" },
        $push: {
          statusHistory: {
            from: doc.status,
            to: "Archived",
            changedBy: adminId,
            changedAt: new Date(),
            note: "Archived instead of deleted: the listing has enquiries or test-drive requests.",
          },
        },
      },
    );
    return { kind: "ok", value: { result: "archived", alreadyArchived: false } };
  }

  await Car.deleteOne({ _id: doc._id });
  return {
    kind: "ok",
    value: { result: "deleted", images: (doc.images ?? []).map((i) => i.publicId) },
  };
}
