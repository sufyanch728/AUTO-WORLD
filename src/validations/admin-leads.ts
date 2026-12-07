import { z } from "zod";
import { ENQUIRY_STATUSES, TEST_DRIVE_STATUSES } from "@/config/constants";
import { isDateString } from "@/lib/test-drive-slots";
import { ENQUIRY_TYPES, LEAD_LIMITS } from "./lead";

/** Admin lead queues (SRS 5.11, FR-CRM-001 to 010, API 7.3). */

const expectedUpdatedAt = z.iso.datetime({
  offset: true,
  message: "Reload the record and try again",
});

/** A calendar date (YYYY-MM-DD) in the business timezone; anything else is ignored. */
const dateParam = z.string().trim().refine(isDateString).optional().catch(undefined);

const listBase = {
  q: z.string().trim().max(100).catch("").default(""),
  from: dateParam,
  to: dateParam,
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
};

export const enquiryListQuerySchema = z.object({
  ...listBase,
  status: z
    .enum(["all", ...ENQUIRY_STATUSES])
    .catch("all")
    .default("all"),
  type: z
    .enum(["all", ...ENQUIRY_TYPES])
    .catch("all")
    .default("all"),
});
export type EnquiryListQuery = z.output<typeof enquiryListQuerySchema>;

export const testDriveListQuerySchema = z.object({
  ...listBase,
  status: z
    .enum(["all", "open", ...TEST_DRIVE_STATUSES])
    .catch("all")
    .default("all"),
});
export type TestDriveListQuery = z.output<typeof testDriveListQuerySchema>;

/** Kept in the status history; an empty note is not recorded. */
const statusNote = z.string().trim().max(500, "Use at most 500 characters").optional();

/** The internal note; "" or null removes it. Never shown publicly (SRS 8.3.2). */
const adminNote = z
  .string()
  .trim()
  .max(LEAD_LIMITS.adminNote, `Use at most ${LEAD_LIMITS.adminNote} characters`)
  .nullable()
  .optional();

const needsChange = (v: { status?: string; adminNote?: string | null }) =>
  v.status !== undefined || v.adminNote !== undefined;

export const enquiryUpdateSchema = z
  .object({
    status: z.enum(ENQUIRY_STATUSES).optional(),
    note: statusNote,
    adminNote,
    expectedUpdatedAt,
  })
  .refine(needsChange, { message: "Nothing to change" });
export type EnquiryUpdate = z.output<typeof enquiryUpdateSchema>;

export const testDriveUpdateSchema = z
  .object({
    status: z.enum(TEST_DRIVE_STATUSES).optional(),
    note: statusNote,
    adminNote,
    /** Set after the administrator has seen the overlap warning (FR-CRM-009). */
    confirmOverlap: z.boolean().default(false),
    expectedUpdatedAt,
  })
  .refine(needsChange, { message: "Nothing to change" });
export type TestDriveUpdate = z.output<typeof testDriveUpdateSchema>;
