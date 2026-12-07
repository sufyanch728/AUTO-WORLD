import { notifyTestDrive } from "@/lib/lead-notifications";
import { handlePublicSubmission } from "@/lib/public-form";
import { createTestDriveRequest } from "@/services/leads";
import { testDriveInputSchema } from "@/validations/lead";

/**
 * POST /api/test-drives (SRS 7.3, UC-03): a Pending request for an Available car at a
 * valid slot. It is a request, not a confirmed appointment (BR-006, FR-TD-005).
 */
export async function POST(request: Request) {
  return handlePublicSubmission(request, {
    scope: "test-drive",
    initialStatus: "Pending",
    schema: (settings) =>
      testDriveInputSchema({
        defaultCountry: settings.regional.defaultCountry,
        requireConsent: settings.leads.requireConsent,
      }),
    submit: createTestDriveRequest,
    notify: async (input, result, settings) => {
      if (!result.carSnapshot) return;
      await notifyTestDrive(
        {
          name: input.name,
          email: input.email || undefined,
          phone: input.phone,
          requestedAt: input.requestedAt,
          timezone: settings.regional.timezone,
          carSnapshot: result.carSnapshot,
        },
        settings,
      );
    },
  });
}
