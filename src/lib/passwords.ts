import bcrypt from "bcryptjs";

/**
 * Administrator password hashing (FR-AUTH-003, SRS 8.3.3): bcrypt with cost 12. Only the
 * hash is stored. Used by the sign-in check, the password change and the setup scripts.
 */

export const BCRYPT_COST = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

let dummyHash: Promise<string> | undefined;

/**
 * Compares a password with a stored hash. With no account (hash null) it still runs a
 * comparison, so the response time does not reveal whether an email exists (FR-AUTH-009).
 */
export async function verifyPassword(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (!hash) {
    dummyHash ??= bcrypt.hash("no-such-account-placeholder", BCRYPT_COST);
    await bcrypt.compare(password, await dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}

/** A hash made with a lower cost than the current one should be replaced at next sign-in. */
export function needsRehash(hash: string): boolean {
  return bcrypt.getRounds(hash) < BCRYPT_COST;
}
