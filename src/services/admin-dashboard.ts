import "server-only";
import type { Types } from "mongoose";
import type { CarStatus, EnquiryStatus } from "@/config/constants";
import { connectToDatabase } from "@/lib/db";
import { Car, Enquiry, TestDriveRequest } from "@/models";

/** Dashboard summary (FR-ADM-001, 002, GET /api/admin/dashboard). */

const DAY_MS = 24 * 60 * 60 * 1000;
export const UPCOMING_DAYS = 7;
export const RECENT_ENQUIRIES = 5;

export type DashboardSummary = {
  cars: Record<"Available" | "Reserved" | "Sold" | "Draft", number>;
  newEnquiries: number;
  pendingTestDrives: number;
  recentEnquiries: Array<{
    id: string;
    name: string;
    type: string;
    carTitle?: string;
    status: EnquiryStatus;
    createdAt: string;
  }>;
  upcomingTestDrives: Array<{
    id: string;
    name: string;
    phone: string;
    carTitle: string;
    requestedAt: string;
    timezone: string;
    /** The car is no longer Available (FR-ADM-012). */
    carStatus: CarStatus | "Deleted";
  }>;
};

/** `nowMs` defaults to the request time; callers render after connection(). */
export async function getDashboardSummary(nowMs = Date.now()): Promise<DashboardSummary> {
  await connectToDatabase();
  const now = new Date(nowMs);
  const [statusRows, newEnquiries, pendingTestDrives, recent, upcoming] = await Promise.all([
    Car.aggregate<{ _id: CarStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Enquiry.countDocuments({ status: "New" }),
    TestDriveRequest.countDocuments({ status: "Pending" }),
    Enquiry.find({}, { name: 1, type: 1, carSnapshot: 1, status: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(RECENT_ENQUIRIES)
      .lean<
        Array<{
          _id: Types.ObjectId;
          name: string;
          type: string;
          carSnapshot?: { title: string };
          status: EnquiryStatus;
          createdAt: Date;
        }>
      >(),
    TestDriveRequest.find(
      {
        status: "Confirmed",
        requestedAt: { $gte: now, $lt: new Date(nowMs + UPCOMING_DAYS * DAY_MS) },
      },
      { name: 1, phone: 1, carId: 1, carSnapshot: 1, requestedAt: 1, timezone: 1 },
    )
      .sort({ requestedAt: 1 })
      .limit(50)
      .lean<
        Array<{
          _id: Types.ObjectId;
          name: string;
          phone: string;
          carId: Types.ObjectId;
          carSnapshot: { title: string };
          requestedAt: Date;
          timezone: string;
        }>
      >(),
  ]);

  const carStatuses = new Map(
    (
      await Car.find({ _id: { $in: upcoming.map((t) => t.carId) } }, { status: 1 }).lean<
        Array<{ _id: Types.ObjectId; status: CarStatus }>
      >()
    ).map((c) => [c._id.toString(), c.status]),
  );
  const count = (status: CarStatus) => statusRows.find((r) => r._id === status)?.n ?? 0;

  return {
    cars: {
      Available: count("Available"),
      Reserved: count("Reserved"),
      Sold: count("Sold"),
      Draft: count("Draft"),
    },
    newEnquiries,
    pendingTestDrives,
    recentEnquiries: recent.map((e) => ({
      id: e._id.toString(),
      name: e.name,
      type: e.type,
      carTitle: e.carSnapshot?.title,
      status: e.status,
      createdAt: e.createdAt.toISOString(),
    })),
    upcomingTestDrives: upcoming.map((t) => ({
      id: t._id.toString(),
      name: t.name,
      phone: t.phone,
      carTitle: t.carSnapshot.title,
      requestedAt: t.requestedAt.toISOString(),
      timezone: t.timezone,
      carStatus: carStatuses.get(t.carId.toString()) ?? "Deleted",
    })),
  };
}
