import { type Locator, type Page, expect } from "@playwright/test";

/**
 * Page object for the `GuestOverlay` rendered on top of `/app/*` routes
 * for unauthenticated users (see apps/web/src/components/app/GuestOverlay.tsx).
 *
 * Guests are not redirected to `/auth/login`; the URL stays on the requested
 * `/app/...` route and the overlay covers the layout.
 */
export class GuestOverlayPage {
  readonly page: Page;
  readonly tagline: Locator;
  readonly getStartedLink: Locator;
  readonly signInLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.tagline = page.getByRole("heading", { name: "Your music, your way" });
    this.getStartedLink = page.getByRole("link", { name: "Get Started" });
    this.signInLink = page.getByRole("link", { name: "Sign In" });
  }

  async expectVisible(options: { timeout?: number } = {}) {
    await expect(this.tagline).toBeVisible(options);
    await expect(this.getStartedLink).toBeVisible(options);
    await expect(this.signInLink).toBeVisible(options);
  }

  async expectHidden() {
    await expect(this.tagline).toBeHidden();
  }
}
