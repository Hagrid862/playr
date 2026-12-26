import { customRender } from '@repo/testing/web';
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { act, screen } from '@testing-library/react';
import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Route } from './playlists';

type Lazy = ComponentType & { preload?: () => Promise<void> };

vi.mock('@/components/playlists/playlist-edit-draft.context', () => {
  const Draft = createContext<object | null>(null);
  return {
    PlaylistEditDraftProvider: ({ children }: { children: ReactNode }) => (
      <Draft.Provider value={{ cancel: vi.fn(), save: vi.fn() }}>{children}</Draft.Provider>
    ),
    usePlaylistEditDraft: () => {
      const draft = useContext(Draft);
      if (!draft) throw new Error('No playlist draft');
      return draft;
    },
  };
});
vi.mock('@/hooks/usePersistentNavigation', () => ({ usePersistentNavigation: vi.fn() }));
vi.mock('@/components/app/SubHeader.tsx', () => ({ SubHeader: () => null }));
vi.mock('@/components/library/LibraryGate', () => ({
  LibraryGate: ({ children }: { children: ReactNode }) => children,
}));

const PlaylistsLayout = Route.options.component as Lazy;

describe('playlists layout', () => {
  beforeAll(async () => {
    await PlaylistsLayout.preload?.();
  }, 30_000);

  // The address changes before the outlet does, and the editor must keep its draft until then.
  it('keeps the editor working while the next page is still loading', async () => {
    const { usePlaylistEditDraft } =
      await import('@/components/playlists/playlist-edit-draft.context');
    let finishLoading = () => {};
    const onCatch = vi.fn();

    const root = createRootRoute({ component: Outlet });
    const app = createRoute({ getParentRoute: () => root, path: 'app', component: Outlet });
    const playlists = createRoute({
      getParentRoute: () => app,
      path: 'playlists',
      component: PlaylistsLayout as never,
    });
    const edit = createRoute({
      getParentRoute: () => playlists,
      path: '$playlistId/edit',
      component: function Editor() {
        usePlaylistEditDraft();
        return <p>Editor</p>;
      },
    });
    const library = createRoute({
      getParentRoute: () => app,
      path: 'library',
      loader: () =>
        new Promise<void>((resolve) => {
          finishLoading = resolve;
        }),
      component: () => <p>Library</p>,
    });
    const router = createRouter({
      routeTree: root.addChildren([app.addChildren([playlists.addChildren([edit]), library])]),
      history: createMemoryHistory({ initialEntries: ['/app/playlists/p1/edit'] }),
      defaultPendingMs: 60_000,
      defaultOnCatch: onCatch,
    });

    customRender(<RouterProvider router={router} />);
    expect(await screen.findByText('Editor')).toBeInTheDocument();

    await act(async () => {
      void router.navigate({ to: '/app/library' as never });
    });
    expect(screen.getByText('Editor')).toBeInTheDocument();

    await act(async () => finishLoading());
    expect(await screen.findByText('Library')).toBeInTheDocument();
    expect(onCatch).not.toHaveBeenCalled();
  });
});
