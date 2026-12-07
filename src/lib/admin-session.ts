import "server-only";
import { Types } from "mongoose";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { AdminUser } from "@/models";
import type { ApiErrorCode } from "@/types/api";
import { apiError, getRequestId } from "./api";
import { connectToDatabase, isDatabaseConfigured } from "./db";
import { isSameOrigin } from "./request";
import { isSessionValid, loginHref, sessionMaxAgeSeconds } from "./session-config";

/**
 * The admin Data Access Layer (FR-AUTH-004, 005, SRS 11.1). Every admin page, Route
 * Handler and server action calls one of these. Each request re-reads the account, so a
 * deactivated administrator or a changed password ends existing sessions immediately.
 * Hiding links is never access control; Proxy only redirects early.
 */

export type AdminIdentity = { id: string; name: string; email: string };

/** The signed-in, active administrator for this request, or null. Deduplicated per request. */
export const getCurrentAdmin = cache(async (): Promise<AdminIdentity | null> => {
  await connection(); // request-time only: never part of a prerender
  if (!isDatabaseConfigured()) return null;
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !Types.ObjectId.isValid(id)) return null;

  await connectToDatabase();
  const account = await AdminUser.findById(id, {
    name: 1,
    email: 1,
    isActive: 1,
    passwordChangedAt: 1,
  }).lean<{
    name: string;
    email: string;
    isActive: boolean;
    passwordChangedAt?: Date;
  }>();
  if (!isSessionValid(session, account, Date.now(), sessionMaxAgeSeconds())) return null;
  return { id, name: account!.name, email: account!.email };
});

/** For pages and server actions: redirects to sign-in when there is no valid session. */
export async function requireAdmin(from?: string): Promise<AdminIdentity> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect(loginHref(from));
  return admin;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * For admin Route Handlers: 401 without a valid session, 403 for a state-changing request
 * from another origin (CSRF, SRS 11.2).
 */
export async function requireAdminApi(
  request: Request,
): Promise<{ admin: AdminIdentity; requestId: string } | { response: Response }> {
  const requestId = getRequestId(request);
  const deny = (code: ApiErrorCode, message: string) => ({
    response: apiError(requestId, code, message),
  });
  if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request)) {
    return deny("FORBIDDEN", "This request is not allowed.");
  }
  const admin = await getCurrentAdmin();
  if (!admin) return deny("UNAUTHENTICATED", "Please sign in.");
  return { admin, requestId };
}
