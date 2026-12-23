import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { DashboardPage } from "./dashboard.po";
import {
  createVerifiedUser,
  type VerifiedUser,
} from "./fixtures/authenticated-user.helper";
import {
  createAlbumWithTrack,
  createArtist,
  ensureLibraryReady,
} from "./fixtures/library-content.helper";
import { LoginPage } from "./login.po";
import { PlayerPage } from "./player.po";
import { uniqueLabel } from "./test-data.helper";

interface Accounts {
  previous: VerifiedUser;
  next: VerifiedUser;
  artistName: string;
  albumName: string;
  albumId: string;
  trackName: string;
}

/** Leaves `page` signed in to the "Alicja" account, which owns one album. */
async function setUpAccounts(page: Page): Promise<Accounts> {
  const next = await createVerifiedUser(page, {
    prefix: "tabs_b",
    firstName: "Bianca",
    logoutAfter: true,
  });
  const previous = await createVerifiedUser(page, {
    prefix: "tabs_a",
    firstName: "Alicja",
  });
  await ensureLibraryReady(page);
  const artistName = uniqueLabel("Tab artist");
  const albumName = uniqueLabel("Tab album");
  const trackName = uniqueLabel("Tab song");
  await createArtist(page, artistName);
  const { albumId } = await createAlbumWithTrack(page, {
    artistName,
    albumName,
    trackName,
  });
  return { previous, next, artistName, albumName, albumId, trackName };
}

/** Opens a second tab on the album page and starts playing it there. */
async function openPlayingTab(context: BrowserContext, accounts: Accounts) {
  const tab = await context.newPage();
  const sockets: { isClosed(): boolean }[] = [];
  tab.on("websocket", (socket) => {
    if (socket.url().includes("/socket.io/")) sockets.push(socket);
  });
  await tab.goto(`/app/library/albums/${accounts.albumId}`);
  await tab
    .getByRole("main")
    .getByRole("button", { name: "Play", exact: true })
    .click();
  await expect(new PlayerPage(tab).trackTitle).toHaveText(accounts.trackName);
  const audio = (await tab.locator("audio").elementHandle())!;
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => !el.paused))
    .toBe(true);
  // The test file is short; keep it playing until the account changes.
  await audio.evaluate((el: HTMLAudioElement) => (el.loop = true));
  await expect.poll(() => sockets.length).toBeGreaterThan(0);
  return { tab, audio, sockets };
}

async function expectNoPreviousAccountData(tab: Page, accounts: Accounts) {
  for (const value of [
    accounts.trackName,
    accounts.albumName,
    accounts.artistName,
  ]) {
    await expect(tab.getByText(value)).toHaveCount(0);
  }
  // A signed-in account without music still gets an empty player.
  await expect(
    tab.getByTestId("track-title").filter({ hasNotText: "No track selected" }),
  ).toHaveCount(0);
  expect(
    await tab.evaluate(() => navigator.mediaSession.metadata?.title ?? null),
  ).toBeNull();
}

test("another tab follows a logout and the next sign-in", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const accounts = await setUpAccounts(page);
  await page.goto("/app");
  const { tab, audio, sockets } = await openPlayingTab(context, accounts);

  await new DashboardPage(page).logout();

  await expect(tab).toHaveURL(/\/auth\/login/);
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.paused))
    .toBe(true);
  await expect
    .poll(() => sockets.every((socket) => socket.isClosed()))
    .toBe(true);
  await expectNoPreviousAccountData(tab, accounts);

  await new LoginPage(page).login(accounts.next.email, accounts.next.password);
  await expect(page).toHaveURL(/\/app\/?$/);

  await expect(tab).toHaveURL(/\/app\/?$/);
  await expect(tab.getByRole("main").getByText(/, Bianca$/)).toBeVisible();
  await expectNoPreviousAccountData(tab, accounts);
});

test("another tab switches accounts and drops late responses", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const accounts = await setUpAccounts(page);
  await page.goto("/app");
  const { tab, audio } = await openPlayingTab(context, accounts);
  const main = tab.getByRole("main");
  const searchLink = new DashboardPage(tab).sidebar.getByRole("link", {
    name: "Search",
    exact: true,
  });
  const searchInput = tab.getByTestId("search-input-field");
  const previousQuery = "Vesuvian marigold";

  await searchLink.click();
  await searchInput.fill(previousQuery);
  await searchInput.press("Enter");
  await expect(main.getByText("No results found")).toBeVisible();

  // A token refresh in the other tab is not an account change.
  await page.reload();
  await expect(page.getByRole("main").getByText(/, Alicja$/)).toBeVisible();
  await expect(tab).toHaveURL(/\/app\/search\?/);
  await expect(new PlayerPage(tab).trackTitle).toHaveText(accounts.trackName);
  expect(await audio.evaluate((el: HTMLAudioElement) => el.paused)).toBe(false);

  // Fetch the previous account's results now, but deliver them after the switch.
  const fetched = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const delivered = Promise.withResolvers<void>();
  await tab.route(
    "**/search/library?*",
    async (route) => {
      const response = await route.fetch();
      fetched.resolve();
      await release.promise;
      // The page may already have aborted the request.
      await route.fulfill({ response }).catch(() => {});
      delivered.resolve();
    },
    { times: 1 },
  );
  await searchInput.fill(accounts.albumName);
  await searchInput.press("Enter");
  await fetched.promise;

  // Sign in to the other account without logging out first.
  await page.goto("/auth/login");
  await new LoginPage(page).login(accounts.next.email, accounts.next.password);
  await expect(page).toHaveURL(/\/app\/?$/);

  await expect(tab).toHaveURL(/\/app\/?$/);
  await expect(main.getByText(/, Bianca$/)).toBeVisible();
  release.resolve();
  await delivered.promise;
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.paused))
    .toBe(true);
  await expectNoPreviousAccountData(tab, accounts);

  await searchLink.click();
  await expect(searchInput).toHaveValue("");
  await expect(main.getByText("Start searching...")).toBeVisible();
  await expect(tab.getByText(previousQuery)).toHaveCount(0);
  await expectNoPreviousAccountData(tab, accounts);
});
