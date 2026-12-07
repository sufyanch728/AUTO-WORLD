import { loadEnvConfig } from "@next/env";

/**
 * Loads .env / .env.local the same way Next.js does, so scripts see the same values
 * as `next dev`. Scripts run with `--conditions=react-server` so server-only modules load.
 */
export function loadScriptEnv(): void {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
}

export function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

/** Prints the host only, never credentials (SRS 13.2). */
export function describeMongoUri(uri: string): string {
  try {
    const u = new URL(uri);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    return "(unparseable MONGODB_URI)";
  }
}
