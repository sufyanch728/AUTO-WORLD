import { test as base, expect, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./config";

/**
 * Each test gets its own client address, so the public-form rate limit (5 per 10 minutes
 * per IP) never carries over from one test to the next. The app reads the client address
 * from X-Forwarded-For, as it does behind the hosting proxy.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    const n = testInfo.workerIndex * 1000 + testInfo.repeatEachIndex * 100 + testInfo.retry;
    const id = `${testInfo.project.name}|${testInfo.titlePath.join("|")}|${n}`;
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    await provide({
      "x-forwarded-for": `10.${(hash >> 16) & 255}.${(hash >> 8) & 255}.${hash & 255}`,
    });
  },
});

export { expect };

/** Seeded listings (scripts/seed-data.ts). */
export const SEED = {
  corolla: { title: "Toyota Corolla Altis 1.8 Grande", slug: "toyota-corolla-2023-s001" },
  civic: { title: "Honda Civic RS Turbo", slug: "honda-civic-2024-s002" },
  tucson: { title: "Hyundai Tucson AWD Ultimate" },
  sportage: { title: "Kia Sportage Alpha" },
  bmw: { title: "BMW 320i M Sport" },
};

/**
 * Opens a page and waits until it is idle, so React has hydrated before the test types.
 * Typing earlier can be lost: the input shows the text but the form state never sees it.
 */
export async function ready(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

/** Public forms refuse submissions completed faster than 3 seconds (FR-ENQ-008). */
export async function waitLikeAPerson(page: Page) {
  await page.waitForTimeout(3_200);
}

export async function signIn(page: Page, password = E2E_ADMIN.password) {
  await ready(page, "/admin/login");
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
