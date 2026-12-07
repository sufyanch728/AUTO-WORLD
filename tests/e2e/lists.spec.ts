import { SEED, expect, ready, test } from "./fixtures";

/** Compare and Favourites, kept in the browser (FR-COMP, FR-FAV). */

test("two cars can be compared side by side, and the comparison survives a reload", async ({
  page,
}) => {
  await ready(page, `/cars/${SEED.corolla.slug}`);
  await page.getByRole("button", { name: `Compare ${SEED.corolla.title}` }).click();
  await expect(
    page.getByRole("button", { name: `In comparison ${SEED.corolla.title}` }),
  ).toHaveAttribute("aria-pressed", "true");

  await ready(page, `/cars/${SEED.civic.slug}`);
  await page.getByRole("button", { name: `Compare ${SEED.civic.title}` }).click();

  await ready(page, "/compare");
  const table = page.getByRole("table", { name: "Comparison of 2 cars" });
  await expect(table).toBeVisible();
  await expect(table).toContainText(SEED.corolla.title);
  await expect(table).toContainText(SEED.civic.title);
  await expect(page).toHaveURL(/cars=/); // shareable

  await page.reload();
  await expect(page.getByRole("table", { name: "Comparison of 2 cars" })).toBeVisible();

  await page.getByRole("button", { name: `Remove ${SEED.civic.title}` }).click();
  await expect(page.getByRole("table", { name: "Comparison of 1 cars" })).toBeVisible();
});

test("a saved favourite is listed and can be removed", async ({ page }) => {
  await ready(page, `/cars/${SEED.civic.slug}`);
  await page.getByRole("button", { name: `Save ${SEED.civic.title}` }).click();
  await expect(page.getByRole("button", { name: `Saved ${SEED.civic.title}` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await ready(page, "/favourites");
  await expect(page.getByRole("link", { name: SEED.civic.title }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: SEED.civic.title }).first()).toBeVisible();

  await page.getByRole("button", { name: `Remove ${SEED.civic.title} from favourites` }).click();
  await expect(page.getByRole("link", { name: SEED.civic.title })).toHaveCount(0);
});
