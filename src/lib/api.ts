import "server-only";
import { NextResponse } from "next/server";
import type { ApiError, ApiErrorCode, ApiSuccess, PaginationMeta } from "@/types/api";

/** JSON responses in the SRS 7.4 contract, each carrying a request id for log correlation. */

export function getRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id");
  return incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
}

export function apiOk<T>(
  requestId: string,
  data: T,
  {
    meta,
    status = 200,
    headers,
  }: { meta?: PaginationMeta; status?: number; headers?: HeadersInit } = {},
) {
  const body: ApiSuccess<T> = { success: true, data, ...(meta && { meta }), requestId };
  return NextResponse.json(body, { status, headers: { "x-request-id": requestId, ...headers } });
}

const STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export function apiError(
  requestId: string,
  code: ApiErrorCode,
  message: string,
  { fields, headers }: { fields?: Record<string, string>; headers?: HeadersInit } = {},
) {
  const body: ApiError = {
    success: false,
    error: { code, message, ...(fields && { fields }) },
    requestId,
  };
  return NextResponse.json(body, {
    status: STATUS[code],
    headers: { "x-request-id": requestId, ...headers },
  });
}
