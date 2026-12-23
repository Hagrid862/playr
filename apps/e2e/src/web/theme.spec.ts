import { expect, test } from "@playwright/test";

const html = "html";

test.describe("Theme", () => {
  test("follows the system theme by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/auth/login");
    await expect(page.locator(html)).toHaveClass(/\blight\b/);

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator(html)).toHaveClass(/\bdark\b/);
  });

  test("keeps the chosen theme over the system one after reload", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/auth/login");
    await page.evaluate(() => localStorage.setItem("theme", "light"));
    await page.reload();

    await expect(page.locator(html)).toHaveClass(/\blight\b/);
    await expect(page.locator(html)).not.toHaveClass(/\bdark\b/);
  });
});
