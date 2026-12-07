import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "@/config/constants";
import { emailSchema, trimmed } from "./common";

/** Admin user input (SRS 8.3.3, FR-AUTH-003). */

export const PASSWORD_MAX_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

export const adminCreateSchema = z.object({
  name: trimmed(2, 100),
  email: emailSchema,
  password: passwordSchema,
});
export type AdminCreateInput = z.output<typeof adminCreateSchema>;
