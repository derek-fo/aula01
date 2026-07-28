import { test, expect } from "@playwright/test";

test("open playwright site", async ({ page }) => {
  await page.goto("https://playwright.dev/");
  await expect(page.getByText("Get started")).toBeVisible();
});
