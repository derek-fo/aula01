import { test, expect, type Page } from "@playwright/test";

test("open playwright site", async ({ page }: { page: Page }) => {
  await test.step("open site", async () => {
    // actions
    await page.goto("https://playwright.dev/");

    // locator
    const buttonGetStarted = page.getByText("Get started");

    await buttonGetStarted.click();

    // expect/verification
    await expect(page).toHaveURL("https://playwright.dev/docs/intro");
  });
});

test("open playwright site and click on get started button", async ({
  page,
}: {
  page: Page;
}) => {
  await page.goto("https://playwright.dev/");

  await page.locator('[class="getStarted_Sjon"]').click();

  const getStartedPath = await page.url();
  await expect(getStartedPath).toBe("https://playwright.dev/docs/intro");
});
