import { endSession } from '@/lib/session-boundary';
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUnsavedChangesGuard } from './use-unsaved-changes-guard';

let dirty = true;

async function renderApp() {
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const routeTree = rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/edit',
      component: function Edit() {
        useUnsavedChangesGuard(() => dirty);
        return <p>editing</p>;
      },
    }),
    createRoute({ getParentRoute: () => rootRoute, path: '/songs', component: () => <p>songs</p> }),
  ]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/edit'] }),
  });
  render(<RouterProvider router={router as never} />);
  await screen.findByText('editing');
  return router;
}

const leave = async (router: Awaited<ReturnType<typeof renderApp>>) => {
  await act(async () => {
    void router.navigate({ to: '/songs' as never });
  });
};

describe('useUnsavedChangesGuard', () => {
  afterEach(() => {
    dirty = true;
    vi.restoreAllMocks();
  });

  it('stays on the page when the changes are to be kept', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const router = await renderApp();

    await leave(router);

    expect(confirm).toHaveBeenCalledWith('Discard unsaved changes?');
    expect(screen.getByText('editing')).toBeInTheDocument();
  });

  it('leaves once discarding is confirmed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const router = await renderApp();

    await leave(router);

    expect(await screen.findByText('songs')).toBeInTheDocument();
  });

  it('does not ask when there is nothing to lose, or nobody to keep it for', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    dirty = false;
    await leave(await renderApp());
    expect(await screen.findByText('songs')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('does not ask after the session has ended', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const router = await renderApp();
    endSession();

    await leave(router);

    expect(await screen.findByText('songs')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });
});
