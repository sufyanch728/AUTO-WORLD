import { signOut } from "@/auth";
import { RATE_LIMITS } from "@/config/constants";
import { apiError, apiOk } from "@/lib/api";
import { requireAdminApi } from "@/lib/admin-session";
import { connectToDatabase } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/passwords";
import { zodFieldErrors } from "@/lib/public-form";
import { isRateLimited, rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request";
import { AdminUser } from "@/models";
import { passwordChangeSchema } from "@/validations/admin";
import { log } from "@/lib/logger";

/**
 * POST /api/admin/account/password (SRS 7.3, FR-AUTH-010): change one's own password
 * after re-entering the current one. Every session, including this one, then ends.
 */
export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;

  const body = await readJsonBody(request, 4096);
  if (!body.ok) return apiError(requestId, "VALIDATION_ERROR", "The form could not be read.");
  const parsed = passwordChangeSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiError(requestId, "VALIDATION_ERROR", "Please check the highlighted fields.", {
      fields: zodFieldErrors(parsed.error),
    });
  }

  if (await isRateLimited("password-change", admin.id, RATE_LIMITS.passwordChange)) {
    return apiError(requestId, "RATE_LIMITED", "Too many attempts. Please wait 15 minutes.", {
      headers: { "Retry-After": String(RATE_LIMITS.passwordChange.windowSeconds) },
    });
  }

  try {
    await connectToDatabase();
    const account = await AdminUser.findById(admin.id)
      .select("+passwordHash")
      .lean<{ passwordHash: string }>();
    if (!account || !(await verifyPassword(parsed.data.currentPassword, account.passwordHash))) {
      await rateLimit("password-change", admin.id, RATE_LIMITS.passwordChange);
      return apiError(requestId, "VALIDATION_ERROR", "Your current password is incorrect.", {
        fields: { currentPassword: "Your current password is incorrect" },
      });
    }

    await AdminUser.updateOne(
      { _id: admin.id },
      {
        $set: {
          passwordHash: await hashPassword(parsed.data.newPassword),
          passwordChangedAt: new Date(),
        },
      },
    );
    log.info("auth.password_changed", { requestId });
  } catch (error) {
    log.error("auth.password_change_failed", { requestId, error });
    return apiError(requestId, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }

  await signOut({ redirect: false });
  return apiOk(requestId, { signedOut: true });
}
