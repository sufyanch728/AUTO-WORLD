import "server-only";
import { z } from "zod";

/**
 * Server environment (SRS v1.1, section 9.5).
 * Parsed lazily so `next build` works before credentials exist; the first
 * server code that needs a value fails fast with a clear message instead.
 */
const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z.string().trim().min(1, "MONGODB_URI is required"),
  AUTH_SECRET: z.string().trim().min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_URL: optional.pipe(z.url().optional()),
  ADMIN_SESSION_MAX_AGE_HOURS: z.coerce.number().int().min(1).max(72).default(8),
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1, "CLOUDINARY_CLOUD_NAME is required"),
  CLOUDINARY_API_KEY: z.string().trim().min(1, "CLOUDINARY_API_KEY is required"),
  CLOUDINARY_API_SECRET: z.string().trim().min(1, "CLOUDINARY_API_SECRET is required"),
  CLOUDINARY_UPLOAD_FOLDER: z.string().trim().min(1).default("car-dealership/cars"),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  RATE_LIMIT_STORE_URL: optional,
  RATE_LIMIT_STORE_TOKEN: optional,
  EMAIL_SERVER: optional,
  EMAIL_FROM: optional,
  TURNSTILE_SECRET_KEY: optional,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    // Names only: values are never logged (SRS 13.2).
    throw new Error(`Invalid server environment:\n${problems}\nSee .env.example.`);
  }
  return result.data;
}

export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
