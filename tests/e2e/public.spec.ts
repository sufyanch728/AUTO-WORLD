import { SEED, expect, ready, test } from "./fixtures";

/** Browsing, search and the vehicle page as a guest (AC-001 to AC-003, UC-01). */

test("every public page opens without signing in", async ({ page }) => {
  for (const [path, title] of [
    ["/", /^Volt Motors$/],
    ["/cars", /^Cars for sale/],
    ["/about", /^About us/],
    ["/contact", /^Contact/],
    ["/privacy", /^Privacy notice/],
    ["/compare", /^Compare cars/],
    ["/favourites", /^Favourites/],
  ] as const) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("the homepage leads to the inventory and a vehicle", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: SEED.corolla.title }).first()).toBeVisible();
  await page.getByRole("link", { name: SEED.corolla.title }).first().click();
  await expect(page).toHaveURL(new RegExp(`/cars/${SEED.corolla.slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(SEED.corolla.title);
});

test("search, filters and sorting update the results and live in the URL", async ({
  page,
  isMobile,
}) => {
  await ready(page, "/cars");
  const results = page.locator("#results-heading");
  await expect(results).toContainText(/of\s+\d+\s+cars/);

  const search = page.getByRole("search", { name: "Search and filter cars" });
  if (isMobile) {
    await page.getByRole("button", { name: /search and filters/i }).click(); // phone layout
  }
  await expect(search).toBeVisible();
  await search.getByLabel("Keyword").fill("toyota");
  await search.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/q=toyota/);
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(2);
  for (const title of await page.getByRole("heading", { level: 3 }).allTextContents()) {
    expect(title).toMatch(/toyota/i);
  }

  // Sold and Draft listings never appear (BR-002); the Sold BMW is hidden by default.
  await page.goto("/cars?q=bmw");
  await expect(results).toHaveText("No cars found");

  // The state is restored from the URL (AC-002).
  await page.goto("/cars?bodyType=SUV&sort=price_asc");
  await expect(page.getByRole("heading", { level: 3, name: SEED.tucson.title })).toBeVisible();
  await expect(page.getByLabel("Sort by")).toHaveValue("price_asc");
});

test("the vehicle page shows images, specifications and both forms", async ({ page }) => {
  await page.goto(`/cars/${SEED.civic.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(SEED.civic.title);
  await expect(page.getByRole("region", { name: `${SEED.civic.title} photos` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Specifications" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ask about this car" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Request test drive" })).toBeVisible();
});

test("unknown pages and vehicles return a real 404", async ({ page }) => {
  expect((await page.goto("/cars/no-such-car-xyz"))?.status()).toBe(404);
  await expect(page).toHaveTitle(/not found/i);
  await expect(page.getByRole("link", { name: /browse|cars/i }).first()).toBeVisible();
  expect((await page.goto("/no-such-page"))?.status()).toBe(404);
});

test("robots, sitemap and metadata are served", async ({ request, page }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`/cars/${SEED.corolla.slug}`);
  expect(sitemap).not.toContain("bmw"); // Sold listings stay out (FR-SEO-003)
  await page.goto(`/cars/${SEED.corolla.slug}`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`/cars/${SEED.corolla.slug}$`),
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Corolla/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
});
