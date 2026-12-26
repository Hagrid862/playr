import { test, expect } from "@playwright/test";
import { DashboardPage } from "./dashboard.po";
import { createVerifiedUser } from "./fixtures/authenticated-user.helper";
test.describe("Library Management Workflow", () => {
  test("should create and view a library", async ({ page }) => {
    await createVerifiedUser(page, { prefix: "lib_user" });

    const dashboardPage = new DashboardPage(page);
    await dashboardPage.gotoLibraryOverview();

    const libraryNotCreated = page.getByText(
      /You don't have a library yet\.?/i,
    );
    const libraryCreated = page.getByText("Your Library");
    await expect(libraryNotCreated.or(libraryCreated)).toBeVisible({
      timeout: 15000,
    });
    if (!(await libraryCreated.isVisible())) {
      await dashboardPage.createLibrary();
    }

    await expect(page.getByText("Your Library")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("library-overview-stats")).toBeVisible();

    await page.goto("/app");
    await dashboardPage.gotoLibraryOverview();
    await expect(page.getByText("Your Library")).toBeVisible();
  });
});
