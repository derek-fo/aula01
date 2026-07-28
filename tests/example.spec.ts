import { test, expect } from "@playwright/test";

test("open playwright site", async ({ page }) => {
  // actions
  await page.goto("https://playwright.dev/");

  // locator
  const buttonGetStarted = page.getByText("Get started");

 await buttonGetStarted.click();
  // expect/verification
  await expect(page).toHaveURL("https://playwright.dev/docs/intro")});
