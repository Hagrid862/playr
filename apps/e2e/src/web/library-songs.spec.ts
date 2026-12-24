import { expect, type Page, test } from "@playwright/test";
import { createVerifiedUser } from "./fixtures/authenticated-user.helper";
import {
  createAlbumWithTrack,
  createArtist,
  ensureLibraryReady,
} from "./fixtures/library-content.helper";
import { LibrarySongsPage } from "./library-songs.po";
import { LoginPage } from "./login.po";
import { PlayerPage } from "./player.po";
import { uniqueLabel } from "./test-data.helper";

test.describe("Library Songs Workflow", () => {
  let page: Page;
  let songsPage: LibrarySongsPage;
  let playerPage: PlayerPage;
  let user: Awaited<ReturnType<typeof createVerifiedUser>>;

  const artistName = uniqueLabel("Songs Artist");
  const albumName = uniqueLabel("Songs Album");
  const trackName = uniqueLabel("Songs Track");
  const editedTrackName = `${trackName} Edited`;

  test.describe.configure({ mode: "serial", timeout: 120_000 });

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    songsPage = new LibrarySongsPage(page);
    playerPage = new PlayerPage(page);

    user = await createVerifiedUser(page, { prefix: "songs_user" });
    await ensureLibraryReady(page);
    await createArtist(page, artistName);
    await createAlbumWithTrack(page, {
      artistName,
      albumName,
      trackName,
    });
  });

  test.afterAll(async () => {
    if (page) await page.close();
  });

  test("should list uploaded tracks on songs page", async () => {
    await songsPage.gotoSongsList();
    await songsPage.expectTrackVisible(trackName);
  });

  test("should keep a row's actions on screen on a tablet", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
      isMobile: true,
    });
    const tablet = await context.newPage();
    const loginPage = new LoginPage(tablet);
    await loginPage.goto();
    await loginPage.login(user.email, user.password);
    await expect(tablet).toHaveURL(/\/app/, { timeout: 15000 });

    await new LibrarySongsPage(tablet).gotoSongsList();
    await expect(
      tablet.getByRole("button", { name: `More actions for ${trackName}` }),
    ).toBeInViewport({ ratio: 1 });
    await context.close();
  });

  test("should play track from songs table", async () => {
    await songsPage.gotoSongsList();
    await songsPage.playTrackFromRow(trackName);
    await expect(playerPage.trackTitle).toHaveText(trackName, {
      timeout: 15000,
    });
  });

  test("should edit track metadata", async () => {
    await songsPage.gotoSongsList();
    await songsPage.editTrackFromContextMenu(trackName);
    await expect(page).toHaveURL(/\/edit/);
    await page.getByLabel("Track Title").clear();
    await page.getByLabel("Track Title").fill(editedTrackName);
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page).toHaveURL(/\/app\/library\/albums\/[^/]+$/, {
      timeout: 30000,
    });
    await songsPage.gotoSongsList();
    await songsPage.expectTrackVisible(editedTrackName);
  });

  test("should delete track from songs page", async () => {
    await songsPage.gotoSongsList();
    await songsPage.deleteTrackFromContextMenu(editedTrackName);
    await expect(
      songsPage.songsTable
        .getByRole("row")
        .filter({ hasText: editedTrackName }),
    ).not.toBeVisible({ timeout: 10000 });
  });
});
