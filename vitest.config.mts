import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve "@/..." from tsconfig paths natively (replaces the vite-tsconfig-paths plugin).
    tsconfigPaths: true,
    // "server-only" throws outside React Server Components; stub it for unit tests.
    // fileURLToPath (not .pathname) so paths with spaces, e.g. "AUTO WORLD", resolve.
    alias: {
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    env: { LOG_LEVEL: "warn" }, // keep test output readable; warnings and errors still show
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
  },
});
