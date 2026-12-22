import { expect, test } from "@playwright/test";

test("showcase renders in English and Vietnamese", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: /Founder learning/ })).toBeVisible();
  await page.goto("/vi");
  await expect(page.getByRole("heading", { name: /Học làm founder/ })).toBeVisible();
});
