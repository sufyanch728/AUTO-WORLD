import type { Locator, Page } from "@playwright/test";
import { SEED, expect, ready, signIn, test } from "./fixtures";

/**
 * The admin journeys (UC-04 to UC-07): sign-in, vehicle CRUD and status changes, lead
 * processing and settings. Every change made here is undone, so the public suite sees
 * the seed data.
 */
test.describe.configure({ mode: "serial" });

/**
 * Next.js keeps the previous page mounted but hidden after a client navigation, so field
 * lookups are limited to what the user can see.
 */
const visible = (locator: Locator) => locator.filter({ visible: true });

/** Clicks the confirm button of the app's confirmation dialog when one opens. */
async function confirmIfAsked(page: Page, label: string | RegExp) {
  const dialog = page.getByRole("dialog");
  try {
    await dialog.waitFor({ state: "visible", timeout: 1_500 });
  } catch {
    return;
  }
  await dialog.getByRole("button", { name: label }).click();
}

test("admin pages need a session and a wrong password is refused", async ({ page }) => {
  await ready(page, "/admin/cars");
  await expect(page).toHaveURL(/\/admin\/login/);
  await signIn(page, "not the right password");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("the dashboard summarises listings and leads", async ({ page }) => {
    await expect(page).toHaveTitle(/^Dashboard/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome");
    await expect(page.getByRole("link", { name: /enquiries/i }).first()).toBeVisible();
  });

  test("a draft is created, edited, held back from publishing and deleted", async ({ page }) => {
    await ready(page, "/admin/cars/new");
    await visible(page.getByLabel(/^Title/)).fill("Playwright Test Coupe");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page).toHaveURL(/\/admin\/cars\/[a-f0-9]{24}$/);
    await expect(page.getByText("Needed before publishing:")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();

    await visible(page.getByLabel(/^Brand/)).fill("Playwright");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();
    await page.reload();
    await expect(visible(page.getByLabel(/^Brand/))).toHaveValue("Playwright");

    // A draft is never public.
    const slug = await visible(page.getByLabel("Web address (slug)")).inputValue();
    expect((await page.request.get(`/cars/${slug}`)).status()).toBe(404);

    await page.getByRole("button", { name: "Delete…" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete listing" }).click();
    await expect(page).toHaveURL(/\/admin\/cars$/);
    await expect(page.getByRole("link", { name: "Playwright Test Coupe" })).toHaveCount(0);
  });

  test("a status change shows on the public site at once", async ({ page, context }) => {
    await ready(page, "/admin/cars?q=civic");
    await page.getByRole("link", { name: SEED.civic.title }).first().click();
    await page.getByRole("button", { name: "Mark reserved" }).click();
    await confirmIfAsked(page, "Mark reserved");
    const visitor = await context.newPage();
    try {
      await expect(page.getByRole("button", { name: "Mark available" })).toBeVisible();

      // The admin button flips as soon as the action returns; the public page follows once
      // the cache entry is expired, so reload until it does.
      await visitor.goto(`/cars/${SEED.civic.slug}`);
      await expect(async () => {
        await visitor.reload();
        await expect(visitor.getByText(/test drives are not available/i).first()).toBeVisible({
          timeout: 2_000,
        });
        await expect(visitor.getByRole("button", { name: "Request test drive" })).toHaveCount(0, {
          timeout: 2_000,
        });
      }).toPass({ timeout: 20_000 });
    } finally {
      // Put the listing back even if an assertion failed, for the tests that follow.
      if (await page.getByRole("button", { name: "Mark available" }).isVisible()) {
        await page.getByRole("button", { name: "Mark available" }).click();
        await confirmIfAsked(page, "Mark available");
        await expect(page.getByRole("button", { name: "Mark reserved" })).toBeVisible();
      }
    }
    await expect(async () => {
      await visitor.reload();
      await expect(visitor.getByRole("button", { name: "Request test drive" })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 20_000 });
    await visitor.close();
  });

  test("an enquiry is marked contacted and noted, with history", async ({ page }) => {
    await ready(page, "/admin/enquiries?status=New");
    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/admin\/enquiries\/[a-f0-9]{24}$/);

    await page.getByLabel(/^Note/).fill("Called back from the E2E suite");
    await page.getByRole("button", { name: "Mark contacted" }).click();
    await expect(page.getByText("Marked contacted")).toBeVisible();
    await expect(page.getByText("Called back from the E2E suite")).toBeVisible(); // history

    await page.locator("#admin-note").fill("Prefers WhatsApp");
    await page.getByRole("button", { name: "Save note" }).click();
    await expect(page.getByText("Note saved")).toBeVisible();
    await page.reload();
    await expect(page.locator("#admin-note")).toHaveValue("Prefers WhatsApp");
  });

  test("a pending test drive is confirmed", async ({ page }) => {
    await ready(page, "/admin/test-drives?status=Pending");
    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/admin\/test-drives\/[a-f0-9]{24}$/);
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await confirmIfAsked(page, /confirm/i);
    await expect(page.getByText("Marked confirmed")).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark completed" })).toBeVisible();
  });

  test("a settings change reaches the homepage", async ({ page }) => {
    await ready(page, "/admin/settings");
    const headline = page.getByLabel(/^Hero headline/);
    const original = await headline.inputValue();
    await headline.fill("Playwright headline");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/settings saved/i)).toBeVisible();

    await ready(page, "/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Playwright headline");

    await ready(page, "/admin/settings");
    await page.getByLabel(/^Hero headline/).fill(original);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/settings saved/i)).toBeVisible();
  });

  test("signing out ends the session", async ({ page }) => {
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await ready(page, "/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});
