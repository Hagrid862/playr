import { expect, test } from "@playwright/test";
import { DashboardPage } from "./dashboard.po";
import { createVerifiedUser } from "./fixtures/authenticated-user.helper";
import {
  createAlbumWithTrack,
  createArtist,
  ensureLibraryReady,
} from "./fixtures/library-content.helper";
import { LoginPage } from "./login.po";
import { TEST_IMAGE_PATH, uniqueLabel } from "./test-data.helper";

test("isolates search history, results and covers when switching accounts", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const accountB = await createVerifiedUser(page, {
    prefix: "switch_b",
    logoutAfter: true,
  });
  await createVerifiedUser(page, { prefix: "switch_a" });
  await ensureLibraryReady(page);
  const artistName = uniqueLabel("Private artist");
  const albumName = uniqueLabel("Private album");
  const accountAOnlyQuery = "Vesuvian marigold";
  await createArtist(page, artistName);
  await createAlbumWithTrack(page, {
    artistName,
    albumName,
    trackName: uniqueLabel("Private song"),
    coverPath: TEST_IMAGE_PATH,
  });

  const dashboard = new DashboardPage(page);
  const searchLink = dashboard.sidebar.getByRole("link", {
    name: "Search",
    exact: true,
  });
  const searchInput = page.getByTestId("search-input-field");
  const main = page.getByRole("main");
  const search = async (value: string) => {
    await searchInput.fill(value);
    await searchInput.press("Enter");
    await expect(page).toHaveURL(/\/app\/search\?/);
  };

  await searchLink.click();
  await search(accountAOnlyQuery);
  await expect(main.getByText("No results found")).toBeVisible();
  await search(albumName);
  const cover = main.getByRole("img", { name: albumName, exact: true });
  await expect(cover).toBeVisible();
  const coverUrl = await cover.getAttribute("src");
  expect(coverUrl).toBeTruthy();
  await searchLink.click();
  await expect(
    main.getByRole("button", { name: albumName, exact: true }),
  ).toBeVisible();
  await expect(
    main.getByRole("button", { name: accountAOnlyQuery, exact: true }),
  ).toBeVisible();
  // Restore A's last query so the test exercises the remembered Search link as well.
  await search(albumName);
  await expect(cover).toBeVisible();

  await page.evaluate(() => {
    document.documentElement.dataset.accountSwitch = "same-document";
  });
  await dashboard.logout();
  await new LoginPage(page).login(accountB.email, accountB.password);
  await expect(page).toHaveURL(/\/app\/?$/);
  await expect(page.locator("html")).toHaveAttribute(
    "data-account-switch",
    "same-document",
  );
  await expect(searchLink).toHaveAttribute("href", /\/app\/search\/?$/);
  await searchLink.click();

  const expectCleanSearch = async () => {
    await expect(searchInput).toHaveValue("");
    await expect(main.getByText("Start searching...")).toBeVisible();
    await expect(main.getByText(albumName, { exact: true })).toHaveCount(0);
    await expect(
      page
        .locator("img")
        .and(page.locator(`[src=${JSON.stringify(coverUrl)}]`)),
    ).toHaveCount(0);
  };
  await expectCleanSearch();

  // Hold B's first search response so a briefly reused result also fails the test.
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(
    "**/search/library?*",
    async (route) => {
      requested.resolve();
      await release.promise;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await search(albumName);
    await requested.promise;
    await expect(cover).toHaveCount(0);
    await expect(main.getByText(albumName, { exact: true })).toHaveCount(0);
  } finally {
    release.resolve();
  }
  await expect(main.getByText(/no (matching )?results/i)).toBeVisible();
  await expect(cover).toHaveCount(0);
  await expect(main.getByText(albumName, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(main.getByText("No results found")).toBeVisible();
  await expect(cover).toHaveCount(0);
  await searchLink.click();
  await expect(searchInput).toHaveValue("");
  await expect(
    main.getByRole("button", { name: albumName, exact: true }),
  ).toBeVisible();
  await expect(main.getByText(accountAOnlyQuery, { exact: true })).toHaveCount(
    0,
  );
});
