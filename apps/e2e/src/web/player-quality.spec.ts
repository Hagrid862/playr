import { expect, test, type Page } from "@playwright/test";
import {
  createVerifiedUser,
  type VerifiedUser,
} from "./fixtures/authenticated-user.helper";
import { seedLibraryWithAlbumAndTrack } from "./fixtures/library-content.helper";
import { LoginPage } from "./login.po";
import { uniqueSuffix } from "./test-data.helper";

const SIZES = [
  { device: "phone", viewport: { width: 390, height: 844 } },
  { device: "tablet", viewport: { width: 820, height: 1180 } },
];

/** The next stream request the audio element makes with this quality. */
function streamOf(page: Page, quality: string) {
  return page.waitForResponse(
    (response) =>
      response.url().includes("/stream?") &&
      new URL(response.url()).searchParams.get("quality") === quality,
  );
}

test.describe("Audio quality below the desktop width", () => {
  const suffix = uniqueSuffix();
  const names = {
    artistName: `Quality Artist ${suffix}`,
    albumName: `Quality Album ${suffix}`,
    trackName: `Quality Track ${suffix}`,
  };
  let user: VerifiedUser;
  let albumId: string;

  test.describe.configure({ mode: "serial", timeout: 120_000 });

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    user = await createVerifiedUser(page, { prefix: `quality_${suffix}` });
    ({ albumId } = await seedLibraryWithAlbumAndTrack(page, names));
    await page.close();
  });

  for (const { device, viewport } of SIZES) {
    test(`changes the playing stream on a ${device}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport,
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      const loginPage = new LoginPage(page);
      await loginPage.goto();
      await loginPage.login(user.email, user.password);
      await expect(page).toHaveURL(/\/app/, { timeout: 15000 });

      // The list of qualities is read once a track starts, and they are
      // transcoded after the upload: start over until they are there.
      const trigger = page.getByRole("button", { name: /^Audio quality:/ });
      const standard = page.getByRole("menuitemradio", { name: "Standard" });
      await expect(async () => {
        await page.goto(`/app/library/albums/${albumId}`);
        await page.getByText(names.trackName).first().tap();
        await page
          .getByRole("button", { name: `Open player: ${names.trackName}` })
          .tap();
        await trigger.tap();
        await expect(standard).toBeEnabled({ timeout: 5000 });
      }).toPass({ timeout: 60_000 });

      const box = await standard.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);

      const stream = streamOf(page, "standard");
      await standard.tap();
      const response = await stream;
      expect(response.ok()).toBe(true);
      expect(response.headers()["x-content-quality"]).toBe("standard");

      await expect(trigger).toHaveAccessibleName("Audio quality: Standard");
      await expect(trigger).toBeInViewport({ ratio: 1 });

      // Playback goes on from the new stream
      const seek = page
        .getByRole("dialog", { name: "Full player" })
        .getByRole("slider", { name: "Seek" });
      const before = Number(await seek.getAttribute("aria-valuenow"));
      await expect
        .poll(async () => Number(await seek.getAttribute("aria-valuenow")))
        .toBeGreaterThan(before);

      await context.close();
    });
  }
});
