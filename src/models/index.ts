import "server-only";
import { AdminUser } from "./admin-user";
import { Car } from "./car";
import { Enquiry } from "./enquiry";
import { RateLimitCounter } from "./rate-limit";
import { SiteSettingsModel } from "./site-settings";
import { TestDriveRequest } from "./test-drive-request";

export { AdminUser, Car, Enquiry, RateLimitCounter, SiteSettingsModel, TestDriveRequest };
export type { AdminUserDoc } from "./admin-user";
export type { CarDoc, CarDocument } from "./car";
export type { EnquiryDoc } from "./enquiry";
export { SITE_SETTINGS_ID } from "./site-settings";
export type { TestDriveRequestDoc } from "./test-drive-request";

/** Every model, for index syncing in scripts. */
export const ALL_MODELS = [
  Car,
  Enquiry,
  TestDriveRequest,
  AdminUser,
  SiteSettingsModel,
  RateLimitCounter,
] as const;
