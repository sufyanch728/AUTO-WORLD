import "server-only";
import type { Types } from "mongoose";
import { AdminUser } from "@/models";

/**
 * Status history for display (FR-CRM-007, AC-023): each entry with the acting
 * administrator's name, or null for system changes.
 */

export type HistoryEntry = {
  from: string | null;
  to: string;
  changedAt: string;
  changedBy: string | null;
  note?: string;
};

type StoredEntry = {
  from?: string | null;
  to: string;
  changedAt: Date;
  changedBy?: Types.ObjectId | null;
  note?: string | null;
};

export async function adminNames(ids: Array<Types.ObjectId | null | undefined>) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map<string, string>();
  const admins = await AdminUser.find({ _id: { $in: unique } }, { name: 1 }).lean<
    Array<{ _id: Types.ObjectId; name: string }>
  >();
  return new Map(admins.map((a) => [a._id.toString(), a.name]));
}

export async function toHistory(entries: StoredEntry[] = []): Promise<HistoryEntry[]> {
  const names = await adminNames(entries.map((e) => e.changedBy));
  return entries.map((h) => ({
    from: h.from ?? null,
    to: h.to,
    changedAt: h.changedAt.toISOString(),
    changedBy: h.changedBy ? (names.get(h.changedBy.toString()) ?? "Former administrator") : null,
    ...(h.note && { note: h.note }),
  }));
}
