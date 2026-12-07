import { SEED, expect, ready, test, waitLikeAPerson } from "./fixtures";

/** Enquiries and test-drive requests from the public site (UC-02, UC-03, AC-005 to AC-008). */

test("a general enquiry from the contact page is sent", async ({ page }, testInfo) => {
  await ready(page, "/contact");
  const form = page.getByRole("region", { name: "Send an enquiry" });
  await form.getByLabel("Name").fill("Playwright Visitor");
  await form.getByLabel("Email").fill(`visitor-${testInfo.project.name}@example.test`);
  await form.getByLabel("Message").fill("Do you accept part exchange on a 2018 hatchback?");
  await waitLikeAPerson(page);
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Thanks – your message has been sent")).toBeVisible();
});

test("the enquiry form explains what is missing", async ({ page }) => {
  await ready(page, "/contact");
  const form = page.getByRole("region", { name: "Send an enquiry" });
  await form.getByLabel("Name").fill("Playwright Visitor");
  await form.getByLabel("Message").fill("Short but long enough message.");
  await waitLikeAPerson(page);
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(form.getByText("Enter an email address or a phone number")).toBeVisible();
});

test("a vehicle enquiry names the car", async ({ page }) => {
  await ready(page, `/cars/${SEED.corolla.slug}`);
  const form = page.getByRole("region", { name: "Ask about this car" });
  await expect(form.getByLabel("Message")).toHaveValue(new RegExp(SEED.corolla.title));
  await form.getByLabel("Name").fill("Playwright Buyer");
  await form.getByLabel("Phone").fill("0300 1234567");
  await waitLikeAPerson(page);
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(form.getByText("Thanks – your message has been sent")).toBeVisible();
});

test("a test drive is requested for an offered slot", async ({ page }, testInfo) => {
  await ready(page, `/cars/${SEED.corolla.slug}`);
  const form = page.getByRole("region", { name: /test drive/i });
  await form.getByLabel("Name").fill("Playwright Driver");
  // A different number per project, so the two runs are not treated as one duplicate.
  await form
    .getByLabel("Phone")
    .fill(testInfo.project.name === "mobile" ? "0300 7654321" : "0300 7654320");

  const date = form.getByLabel("Preferred date");
  await expect(date).toBeEnabled();
  const firstDate = await date.locator("option").nth(1).getAttribute("value");
  await date.selectOption(firstDate!);
  // Times are radio buttons styled as labels; pick the first one offered.
  await form.locator("label:has(input[type=radio])").first().click();
  await expect(form.getByRole("radio").first()).toBeChecked();

  await waitLikeAPerson(page);
  await form.getByRole("button", { name: "Request test drive" }).click();
  await expect(form.getByText("Request received")).toBeVisible();
});

test("a reserved car accepts enquiries but not test drives (BR-007)", async ({ page }) => {
  await ready(page, "/cars?q=sportage");
  await page.getByRole("link", { name: SEED.sportage.title }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(SEED.sportage.title);
  await expect(page.getByRole("heading", { name: "Ask about this car" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Request test drive" })).toHaveCount(0);
});
