import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useImportStatus } from './useImportStatus';

function Importer() {
  const { start, setTracks } = useImportStatus();
  return (
    <>
      <button type="button" onClick={() => start({ hasCover: false, trackCount: 1 })}>
        start
      </button>
      <button type="button" onClick={() => setTracks({ phase: 'done' })}>
        finish
      </button>
    </>
  );
}

async function renderImporter() {
  const rootRoute = createRootRoute({ component: Outlet });
  const importRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: Importer,
  });
  const elsewhereRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/elsewhere',
    component: () => <p>elsewhere</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([importRoute, elsewhereRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('button', { name: 'start' });
  return router;
}

describe('useImportStatus with the router', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the page open during an import unless the user confirms', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const router = await renderImporter();

    await user.click(screen.getByRole('button', { name: 'start' }));
    await act(async () => {
      router.history.push('/elsewhere');
    });

    expect(confirm).toHaveBeenCalled();
    expect(router.history.location.pathname).toBe('/');
  });

  it('lets the redirect after a finished import through without asking', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const router = await renderImporter();

    await user.click(screen.getByRole('button', { name: 'start' }));
    await user.click(screen.getByRole('button', { name: 'finish' }));
    await act(async () => {
      router.history.push('/elsewhere');
    });

    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });
});
