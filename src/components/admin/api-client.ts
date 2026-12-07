"use client";

import type { ApiResponse } from "@/types/api";

/** Calls an admin Route Handler and normalises the SRS 7.4 response for forms. */

export type AdminFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string; fields: Record<string, string> };

export async function adminFetch<T>(
  url: string,
  init: { method: string; body?: unknown },
): Promise<AdminFetchResult<T>> {
  try {
    const response = await fetch(url, {
      method: init.method,
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    const json = (await response.json().catch(() => null)) as ApiResponse<T> | null;
    if (json?.success) return { ok: true, data: json.data };
    if (response.status === 401) {
      const from = window.location.pathname + window.location.search;
      // A full page load, so the sign-in page starts from a clean state.
      const login = new URL("/admin/login", window.location.origin);
      login.search = new URLSearchParams({ reason: "expired", from }).toString();
      window.location.assign(login.href);
    }
    return {
      ok: false,
      status: response.status,
      message: json?.error.message ?? "Something went wrong. Please try again.",
      fields: json?.error.fields ?? {},
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "We couldn't reach the server. Check your connection and try again.",
      fields: {},
    };
  }
}
