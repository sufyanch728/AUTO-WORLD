import { defineConfig, devices } from "@playwright/test";
import { E2E_PORT } from "./tests/e2e/config";

/**
 * End-to-end suite (SRS 14.2): the production build against a seeded throwaway database
 * (tests/e2e/server.ts). Run with `npm run test:e2e`. Set PLAYWRIGHT_CHANNEL=msedge or
 * chrome to use an installed browser instead of Playwright's Chromium.
 */
const channel = process.env.PLAYWRIGHT_CHANNEL || undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  // Tests share one database and change it, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], channel },
      // Public pages on a phone-sized screen; the admin suite runs on desktop only.
      testIgnore: /admin\.spec\.ts/,
    },
  ],
  webServer: {
    command: "npx tsx --conditions=react-server tests/e2e/server.ts",
    url: `http://localhost:${E2E_PORT}/api/health`,
    timeout: 400_000,
    // A fresh server and database each run: a leftover server on the port fails loudly
    // instead of serving stale data (or hanging once its in-memory database is gone).
    // E2E_REUSE_SERVER=1 attaches to one you started yourself, for debugging.
    reuseExistingServer: Boolean(process.env.E2E_REUSE_SERVER),
    stdout: "pipe",
    stderr: "pipe",
  },
});
