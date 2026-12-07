import { cacheLife } from "next/cache";

/**
 * The current calendar year, for render code. Reading the clock directly while rendering
 * a Cache Components route is an error, so the value is cached for a few hours instead.
 */
export async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("hours");
  return new Date().getFullYear();
}
