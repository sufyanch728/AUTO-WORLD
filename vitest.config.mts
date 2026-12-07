import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve "@/..." from tsconfig paths natively (replaces the vite-tsconfig-paths plugin).
    tsconfigPaths: true,
    // "server-only" throws outside React Server Components; stub it for unit tests.
    alias: { "server-only": new URL("./tests/stubs/server-only.ts", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    env: { LOG_LEVEL: "warn" }, // keep test output readable; warnings and errors still show
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
  },
});
