import { expect, test, type Page } from "@playwright/test";

const authPages = [
  { name: "sign in", path: "/auth/login" },
  { name: "sign up", path: "/auth/register" },
  { name: "password reset", path: "/auth/forgot-password" },
];

const viewports = [
  { name: "small phone", width: 360, height: 740 },
  { name: "desktop", width: 1280, height: 800 },
];

async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test.describe("Account forms layout", () => {
  for (const viewport of viewports) {
    for (const authPage of authPages) {
      test(`${authPage.name} fits a ${viewport.name} screen`, async ({
        page,
      }) => {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.goto(authPage.path);
        await expect(page.locator('[data-slot="card-title"]')).toBeVisible();

        await expectNoHorizontalOverflow(page);
      });
    }
  }
});

test.describe("Account forms focus", () => {
  test("sign in focuses email and tabs through fields in order", async ({
    page,
  }) => {
    await page.goto("/auth/login");

    const email = page.getByLabel("Email", { exact: true });
    const password = page.getByLabel("Password", { exact: true });
    const forgotLink = page.getByRole("link", {
      name: "Forgot your password?",
    });

    await expect(email).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(password).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(forgotLink).toBeFocused();
  });

  test("password reset focuses the email field", async ({ page }) => {
    await page.goto("/auth/forgot-password");

    await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
  });

  test("sign up focuses the username field", async ({ page }) => {
    await page.goto("/auth/register");

    await expect(page.getByLabel("Username", { exact: true })).toBeFocused();
  });
});
