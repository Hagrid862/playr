import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { DashboardPage } from "./dashboard.po";
import { expect, test } from "./fixtures/authenticated-user.fixture";

const API_URL = process.env.VITE_API_URL || "http://localhost:8000";

async function refreshCookie(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const cookie = cookies.find(({ name }) => name === "refreshToken");
  expect(cookie).toBeDefined();
  return cookie!.value;
}

/** Refreshes from outside the browser, as someone who kept a copy of the token would. */
function refreshWith(request: APIRequestContext, token: string) {
  return request.post(`${API_URL}/auth/refresh`, {
    headers: { Cookie: `refreshToken=${token}` },
  });
}

/** Resolves once the playback socket runs over WebSocket, and reports the server dropping it. */
async function openPlaybackSocket(page: Page) {
  const opened = page.waitForEvent("websocket", (ws) =>
    ws.url().includes("/socket.io/"),
  );
  await page.reload();
  const socket = await opened;
  const disconnectedByServer = socket.waitForEvent("framereceived", {
    predicate: ({ payload }) => String(payload).startsWith("41/playback"),
    timeout: 30000,
  });
  // Engine.IO "5" completes the upgrade from polling; later packets use this socket.
  await socket.waitForEvent("framesent", {
    predicate: ({ payload }) => payload === "5",
  });
  return { disconnectedByServer };
}

test.describe("Logout", () => {
  test("revokes the session when the access token has expired", async ({
    page,
    request,
    verifiedUser: _user,
  }) => {
    const token = await refreshCookie(page.context());
    // The server cannot verify this one, just like an expired token.
    await page.route("**/auth/logout", (route) =>
      route.continue({
        headers: {
          ...route.request().headers(),
          authorization: "Bearer expired.access.token",
        },
      }),
    );
    const response = page.waitForResponse("**/auth/logout");

    await new DashboardPage(page).logout();

    expect((await response).status()).toBe(204);
    const cookies = await page.context().cookies();
    expect(cookies.map(({ name }) => name)).not.toContain("refreshToken");
    expect((await refreshWith(request, token)).status()).toBe(401);
  });

  test("closes the playback socket when only the refresh cookie is sent", async ({
    page,
    request,
    verifiedUser: _user,
  }) => {
    const { disconnectedByServer } = await openPlaybackSocket(page);
    const token = await refreshCookie(page.context());

    // Sent past the app, so only the server can be the one closing the socket.
    const response = await page.request.post(`${API_URL}/auth/logout`);

    expect(response.status()).toBe(204);
    await disconnectedByServer;
    expect((await refreshWith(request, token)).status()).toBe(401);
  });

  test("clears the local session while offline", async ({
    page,
    context,
    verifiedUser: _user,
  }) => {
    const dashboard = new DashboardPage(page);
    // Going offline before the shell has loaded would only test a failed chunk download.
    await expect(dashboard.logoutButton).toBeVisible();
    await context.setOffline(true);

    await dashboard.logout();

    await context.setOffline(false);
    await page.reload();
    await expect(page).toHaveURL(/\/auth\/login/);
  });
});
