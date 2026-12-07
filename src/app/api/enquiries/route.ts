import { notifyEnquiry } from "@/lib/lead-notifications";
import { handlePublicSubmission } from "@/lib/public-form";
import { createEnquiry } from "@/services/leads";
import { enquiryInputSchema } from "@/validations/lead";

/**
 * POST /api/enquiries (SRS 7.3, UC-02): a vehicle or general enquiry, saved as New.
 * Public and rate limited; there is no public way to read enquiries (FR-ENQ-006).
 */
export async function POST(request: Request) {
  return handlePublicSubmission(request, {
    scope: "enquiry",
    initialStatus: "New",
    schema: (settings) =>
      enquiryInputSchema({
        defaultCountry: settings.regional.defaultCountry,
        requireConsent: settings.leads.requireConsent,
      }),
    submit: createEnquiry,
    notify: (input, result, settings) =>
      notifyEnquiry(
        {
          type: input.type,
          name: input.name,
          email: input.email || undefined,
          phone: input.phone,
          message: input.message,
          carSnapshot: result.carSnapshot,
        },
        settings,
      ),
  });
}
