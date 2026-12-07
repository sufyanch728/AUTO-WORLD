/** Session lifetime (FR-AUTH-006): ADMIN_SESSION_MAX_AGE_HOURS, 1 to 72, default 8. */
export function sessionMaxAgeSeconds(raw = process.env.ADMIN_SESSION_MAX_AGE_HOURS): number {
  const hours = Number(raw);
  const valid = Number.isInteger(hours) && hours >= 1 && hours <= 72;
  return (valid ? hours : 8) * 3600;
}

export const ADMIN_HOME = "/admin";
export const ADMIN_LOGIN = "/admin/login";

/** Only same-site admin paths are allowed after sign-in, never an open redirect. */
export function safeAdminPath(value: unknown): string {
  if (typeof value !== "string") return ADMIN_HOME;
  if (!/^\/admin(\/[\w\-/]*)?(\?[\w\-=&%.]*)?$/.test(value) || value.startsWith(ADMIN_LOGIN)) {
    return ADMIN_HOME;
  }
  return value;
}

export function loginHref(from?: string, reason?: "expired" | "changed"): string {
  const params = new URLSearchParams();
  if (from && safeAdminPath(from) !== ADMIN_HOME) params.set("from", safeAdminPath(from));
  if (reason) params.set("reason", reason);
  const qs = params.toString();
  return qs ? `${ADMIN_LOGIN}?${qs}` : ADMIN_LOGIN;
}

/** Auth.js session cookie names (plain on http, __Secure- on https; large ones are chunked). */
export function hasSessionCookie(names: Iterable<string>): boolean {
  for (const name of names) {
    if (/^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(name)) return true;
  }
  return false;
}

type SessionLike = {
  user?: { id?: string | null };
  authTime?: number;
  passwordVersion?: number;
} | null;

type AccountLike = { isActive?: boolean | null; passwordChangedAt?: Date | null } | null;

/** Pure check, shared with tests: is this session still valid for this account? */
export function isSessionValid(
  session: SessionLike,
  account: AccountLike,
  nowMs: number,
  maxAgeSeconds: number,
): boolean {
  if (!session?.user?.id || !account?.isActive) return false;
  if (!session.authTime || nowMs - session.authTime > maxAgeSeconds * 1000) return false;
  return (account.passwordChangedAt?.getTime() ?? 0) === (session.passwordVersion ?? 0);
}
