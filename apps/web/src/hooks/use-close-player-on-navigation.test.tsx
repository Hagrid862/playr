import { usePlayerStore } from '@/stores/player-store/player.store';
import {
  Outlet,
  RouterProvider,
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useClosePlayerOnNavigation } from './use-close-player-on-navigation';

let openSearch = () => {};

async function renderApp() {
  const rootRoute = createRootRoute({
    component: function Root() {
      const [searchOpen, setSearchOpen] = useState(false);
      openSearch = () => setSearchOpen(true);
      useClosePlayerOnNavigation({ isOpen: searchOpen, close: () => setSearchOpen(false) });
      return (
        <>
          {searchOpen && <p>search overlay</p>}
          <Outlet />
        </>
      );
    },
  });
  const routeTree = rootRoute.addChildren(
    ['/', '/albums', '/songs'].map((path) =>
      createRoute({ getParentRoute: () => rootRoute, path, component: () => <p>page {path}</p> }),
    ),
  );
  const router = createRouter({ routeTree, history: createBrowserHistory() });
  render(<RouterProvider router={router as never} />);
  await screen.findByText('page /');
  await act(() => router.navigate({ to: '/albums' as never }));
  await screen.findByText('page /albums');
  return router;
}

const expanded = () => usePlayerStore.getState().isPlayerExpanded;
const openPlayer = () => act(() => usePlayerStore.getState().setPlayerExpanded(true));

// One test: a second browser-history router in the same window never finishes loading.
describe('useClosePlayerOnNavigation', () => {
  it('closes the player on Back without leaving the page, and on other navigation', async () => {
    const router = await renderApp();

    openPlayer();
    // The browser's own Back button, not a call through the router
    act(() => window.history.back());
    await waitFor(() => expect(expanded()).toBe(false));
    expect(router.state.location.pathname).toBe('/albums');

    // The queue lies over the player: one Back for each.
    openPlayer();
    act(() => usePlayerStore.getState().setQueueOpen(true));
    act(() => window.history.back());
    await waitFor(() => expect(usePlayerStore.getState().isQueueOpen).toBe(false));
    expect(expanded()).toBe(true);
    act(() => window.history.back());
    await waitFor(() => expect(expanded()).toBe(false));
    expect(router.state.location.pathname).toBe('/albums');

    act(() => openSearch());
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByText('search overlay')).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/albums');

    openPlayer();
    await act(() => router.navigate({ to: '/songs' as never }));
    await waitFor(() => expect(expanded()).toBe(false));
    expect(router.state.location.pathname).toBe('/songs');
  });
});
