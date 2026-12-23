import { expect, test, type Locator, type Page } from "@playwright/test";
import { LoginPage } from "./login.po";
import {
  createVerifiedUser,
  type VerifiedUser,
} from "./fixtures/authenticated-user.helper";
import {
  createLibraryAlbumViaApi,
  createLibraryArtistViaApi,
} from "./fixtures/api.helper";
import {
  ensureLibrary,
  seedLibraryWithAlbumAndTrack,
} from "./fixtures/library-content.helper";
import { uniqueLabel } from "./test-data.helper";

/** Presses Tab until `target` is focused, so the test proves it can be reached. */
async function tabTo(page: Page, target: Locator, maxPresses = 100) {
  await expect(target).toBeVisible({ timeout: 30000 });
  for (let press = 0; press < maxPresses; press += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`Not reachable with Tab in ${maxPresses} presses`);
}

/** The pause button only reflects app state, so also check the audio element is advancing. */
async function expectAudioPlaying(page: Page) {
  await expect
    .poll(
      () =>
        page.locator("audio").evaluateAll((elements) =>
          elements.some((element) => {
            const audio = element as HTMLAudioElement;
            return !audio.paused && audio.currentTime > 0;
          }),
        ),
      { timeout: 60000 },
    )
    .toBe(true);
}

/**
 * The guest overlay must cover the bars at the bottom (player, and navigation on phones), and its
 * links must scroll clear of them. A tap alone does not prove it: the modal sets
 * `pointer-events: none` on the body, so taps pass through anything painted over the links.
 */
async function expectGuestLinksClearOfBottomBars(page: Page) {
  const overlay = page.getByRole("dialog", { name: "Your music, your way" });
  const playerBar = page.getByTestId("player-bar");
  await expect(playerBar).toBeVisible();

  for (const name of ["Get Started", "Sign In"]) {
    const link = overlay.getByRole("link", { name });
    // Polled: the links slide in.
    await expect
      .poll(async () => {
        await overlay.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        const linkBox = await link.boundingBox();
        const barBox = await playerBar.boundingBox();
        if (!linkBox || !barBox) return false;
        return linkBox.y + linkBox.height <= barBox.y;
      })
      .toBe(true);
  }

  const isBarCovered = await playerBar.evaluate((el) => {
    const previous = document.body.style.pointerEvents;
    document.body.style.pointerEvents = "auto";
    const box = el.getBoundingClientRect();
    const top = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    );
    document.body.style.pointerEvents = previous;
    return !!top?.closest('[role="dialog"]');
  });
  expect(isBarCovered).toBe(true);
}

function songCard(page: Page, trackName: string): Locator {
  return page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "Recently Added Songs" }),
    })
    .getByRole("button", { name: new RegExp(trackName) });
}

test.describe("Home: from guest screen to first listen", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  let user: VerifiedUser;
  const names = {
    artistName: uniqueLabel("Home Artist"),
    albumName: uniqueLabel("Home Album"),
    trackName: uniqueLabel("Home Song"),
  };

  test("with the keyboard", async ({ page }) => {
    await test.step("guest screen keeps focus on its two links", async () => {
      await page.goto("/app");
      const overlay = page.getByRole("dialog", {
        name: "Your music, your way",
      });
      const getStarted = overlay.getByRole("link", { name: "Get Started" });

      await tabTo(page, getStarted);
      await page.keyboard.press("Tab");
      await expect(
        overlay.getByRole("link", { name: "Sign In" }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(getStarted).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/auth\/register/);
    });

    user = await createVerifiedUser(page, { prefix: "home_user" });

    await test.step("create the library from Home", async () => {
      await tabTo(
        page,
        page.getByRole("button", { name: "Create Library", exact: true }),
      );
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: "Import your first music" }),
      ).toBeVisible({ timeout: 15000 });
    });

    await test.step("open the import form and its file picker", async () => {
      await tabTo(page, page.getByRole("link", { name: "Import music" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/app\/library\/albums\/create/);

      // Listen before tabbing there: Playwright starts intercepting file pickers in
      // the background, and a key press right after can get ahead of it.
      const fileChooser = page.waitForEvent("filechooser");
      await tabTo(
        page,
        page.getByRole("button", { name: /Click here or drop audio files/ }),
      );
      await page.keyboard.press("Enter");
      await fileChooser;
    });

    await seedLibraryWithAlbumAndTrack(page, names);

    await test.step("play the first song from Home", async () => {
      await page.goto("/app");
      await tabTo(page, songCard(page, names.trackName));
      await page.keyboard.press("Enter");

      await expect(page.getByTestId("track-title")).toHaveText(names.trackName);
      await expect(
        page
          .getByLabel("Player Controls")
          .getByRole("button", { name: "Pause" }),
      ).toBeVisible();
      await expectAudioPlaying(page);
    });
  });

  test("with touch on a phone", async ({ browser, baseURL }) => {
    // Short landscape first: both guest links must still be reachable there.
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 667, height: 375 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();

    await page.goto("/app");
    for (const viewport of [
      { width: 390, height: 664 },
      { width: 375, height: 667 },
      { width: 667, height: 375 },
    ]) {
      await page.setViewportSize(viewport);
      await expectGuestLinksClearOfBottomBars(page);
    }
    await page.getByRole("link", { name: "Sign In" }).tap();
    await expect(page).toHaveURL(/\/auth\/login/);
    await page.setViewportSize({ width: 390, height: 664 });

    const loginPage = new LoginPage(page);
    await loginPage.emailInput.fill(user.email);
    await loginPage.passwordInput.fill(user.password);
    await loginPage.submitButton.tap();
    await expect(page).toHaveURL(/\/app/, { timeout: 15000 });

    await songCard(page, names.trackName).tap();
    await expect(
      page
        .getByRole("button", { name: "Pause", exact: true })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expectAudioPlaying(page);

    await page.getByRole("link", { name: "View all songs" }).tap();
    await expect(page).toHaveURL(/\/app\/library\/songs/);
    await expect(page.getByText(names.trackName).first()).toBeVisible();

    await context.close();
  });
});

test("Home puts the newest artist and album first when there are more than 12 (PLA-44)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await createVerifiedUser(page, { prefix: "home_sort" });
  await ensureLibrary(page);

  // One at a time: the order they are added in is what is under test.
  for (let number = 1; number <= 13; number += 1) {
    const artistId = await createLibraryArtistViaApi(page, `Artist ${number}`);
    await createLibraryAlbumViaApi(page, `Album ${number}`, artistId);
  }

  await page.goto("/app");
  for (const noun of ["Artist", "Album"]) {
    const section = page.locator("section").filter({
      has: page.getByRole("heading", { name: `Your ${noun}s` }),
    });
    await expect(section.getByText(new RegExp(`^${noun} \\d+$`))).toHaveText(
      Array.from({ length: 12 }, (_, index) => `${noun} ${13 - index}`),
      { timeout: 30000 },
    );
  }
});
