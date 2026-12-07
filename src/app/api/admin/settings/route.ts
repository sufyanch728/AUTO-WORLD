import { revalidateTag } from "next/cache";
import { apiError, apiOk } from "@/lib/api";
import { logAdminError, parseAdminBody } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { cloudinaryImageLookup, getCloudinaryConfig } from "@/lib/cloudinary";
import { SITE_SETTINGS_TAG } from "@/lib/site-settings";
import { getEditableSettings, saveSettings } from "@/services/admin-settings";
import { settingsUpdateSchema } from "@/validations/site-settings";
import { log } from "@/lib/logger";

/** Read or update site settings (SRS 5.12, FR-SET-001 to 007). */

export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  try {
    return apiOk(guard.requestId, await getEditableSettings());
  } catch (error) {
    return logAdminError("settings read", error, guard.requestId);
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;

  const body = await parseAdminBody(request, requestId, settingsUpdateSchema, 128 * 1024);
  if ("response" in body) return body.response;
  try {
    const config = getCloudinaryConfig();
    const result = await saveSettings(
      body.data.settings,
      {
        expectedUpdatedAt: body.data.expectedUpdatedAt,
        confirmCurrencyChange: body.data.confirmCurrencyChange,
      },
      admin.id,
      config && cloudinaryImageLookup(config),
    );
    switch (result.kind) {
      case "conflict":
        return apiError(requestId, "CONFLICT", result.message);
      case "needs-confirmation":
        // FR-SET-002: the currency changes only after explicit confirmation.
        return apiError(requestId, "CONFLICT", result.message, {
          fields: { confirmCurrencyChange: result.message },
        });
      case "invalid":
        return apiError(requestId, "VALIDATION_ERROR", result.message, { fields: result.fields });
    }
    // Every public page reads settings: expire them at once so the change shows immediately.
    revalidateTag(SITE_SETTINGS_TAG, { expire: 0 });
    log.info("admin.settings_saved", { requestId, currencyChanged: result.currencyChanged });
    return apiOk(requestId, result.value);
  } catch (error) {
    return logAdminError("settings save", error, requestId);
  }
}
