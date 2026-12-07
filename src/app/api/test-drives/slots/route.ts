import type { NextRequest } from "next/server";
import { apiError, apiOk, getRequestId } from "@/lib/api";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/db";
import { getSiteSettings } from "@/lib/site-settings";
import { bookableDates, isDateString, slotsForDate } from "@/lib/test-drive-slots";
import { isCarAvailableForTestDrive } from "@/services/leads";
import { objectIdSchema } from "@/validations/common";
import { log } from "@/lib/logger";

/**
 * GET /api/test-drives/slots?carId=&date= (SRS 7.3, FR-TD-003): the valid slots on a date
 * under the test-drive policy, in the business timezone. Without `date` it lists the
 * dates that have slots, so the picker never offers an invalid choice.
 */
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const params = request.nextUrl.searchParams;
  const noStore = { "Cache-Control": "no-store" };

  const carId = objectIdSchema.safeParse(params.get("carId") ?? "");
  const date = params.get("date");
  if (!carId.success || (date !== null && !isDateString(date))) {
    return apiError(requestId, "VALIDATION_ERROR", "Invalid car or date.", {
      fields: {
        ...(!carId.success && { carId: "Invalid id" }),
        ...(date !== null && !isDateString(date) && { date: "Use YYYY-MM-DD" }),
      },
    });
  }
  if (!isDatabaseConfigured()) {
    return apiError(requestId, "INTERNAL_ERROR", "Booking is unavailable right now.");
  }

  try {
    await connectToDatabase();
    if (!(await isCarAvailableForTestDrive(carId.data))) {
      return apiError(requestId, "NOT_FOUND", "Test drives are not available for this vehicle.", {
        headers: noStore,
      });
    }
    const settings = await getSiteSettings();
    const { timezone } = settings.regional;
    const policy = settings.testDrivePolicy;
    const now = new Date();
    const data = date
      ? { timezone, date, slots: slotsForDate(policy, timezone, date, now) }
      : { timezone, dates: bookableDates(policy, timezone, now) };
    return apiOk(requestId, data, { headers: noStore });
  } catch (error) {
    log.error("api.test_drive_slots_failed", { requestId, error });
    return apiError(requestId, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
}
