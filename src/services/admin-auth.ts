import "server-only";
import { RATE_LIMITS } from "@/config/constants";
import { connectToDatabase } from "@/lib/db";
import { hashPassword, needsRehash, verifyPassword } from "@/lib/passwords";
import { isRateLimited, rateLimit } from "@/lib/rate-limit";
import { AdminUser } from "@/models";
import { signInSchema } from "@/validations/admin";
import { log } from "@/lib/logger";

/**
 * Administrator credential check (FR-AUTH-002, 003, 009, UC-08). Every failure looks the
 * same to the caller, whether the email is unknown, the account inactive or the password
 * wrong. Only failed attempts count toward the limits (BR-015).
 */

export type SignedInAdmin = { id: string; name: string; email: string; passwordVersion: number };

export type CredentialResult =
  { kind: "ok"; admin: SignedInAdmin } | { kind: "invalid" } | { kind: "rate_limited" };

const perIpAndEmail = (ip: string, email: string) => `${ip}|${email}`;

export async function verifyAdminCredentials(raw: unknown, ip: string): Promise<CredentialResult> {
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const { email, password } = parsed.data;

  const [blockedPair, blockedIp] = await Promise.all([
    isRateLimited("signin", perIpAndEmail(ip, email), RATE_LIMITS.failedSignIn),
    isRateLimited("signin-ip", ip, RATE_LIMITS.failedSignInPerIp),
  ]);
  if (blockedPair || blockedIp) return { kind: "rate_limited" };

  await connectToDatabase();
  const admin = await AdminUser.findOne(
    { email },
    { name: 1, email: 1, isActive: 1, passwordChangedAt: 1 },
  )
    .select("+passwordHash")
    .lean<{
      _id: { toString(): string };
      name: string;
      email: string;
      isActive: boolean;
      passwordHash: string;
      passwordChangedAt?: Date;
    }>();

  // Compare even for unknown or inactive accounts so timing reveals nothing.
  const passwordOk = await verifyPassword(password, admin?.passwordHash);
  if (!admin || !admin.isActive || !passwordOk) {
    await Promise.all([
      rateLimit("signin", perIpAndEmail(ip, email), RATE_LIMITS.failedSignIn),
      rateLimit("signin-ip", ip, RATE_LIMITS.failedSignInPerIp),
    ]);
    log.warn("auth.sign_in_failed"); // no email or IP in logs
    return { kind: "invalid" };
  }

  const update: Record<string, unknown> = { lastLoginAt: new Date() };
  if (needsRehash(admin.passwordHash)) update.passwordHash = await hashPassword(password);
  await AdminUser.updateOne({ _id: admin._id }, { $set: update });

  return {
    kind: "ok",
    admin: {
      id: admin._id.toString(),
      name: admin.name,
      email: admin.email,
      passwordVersion: admin.passwordChangedAt?.getTime() ?? 0,
    },
  };
}
