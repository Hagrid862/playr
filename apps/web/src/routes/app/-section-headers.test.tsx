import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { Suspense } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route as AlbumsRoute } from './library/albums';
import { Route as ArtistsRoute } from './library/artists';
import { Route as PlaylistsRoute } from './playlists';

const { location, library } = vi.hoisted(() => ({
  location: { pathname: '' },
  library: {
    privateAlbums: [{ id: 'al-1', name: 'Blue', visibility: 'private' }],
    privateArtists: [{ id: 'ar-1', name: 'Nina' }],
  },
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => options,
  useLocation: () => location,
  useMatch: () => undefined,
  Outlet: () => null,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock('@/stores/library.store', () => ({
  useLibraryStore: (selector: (state: typeof library) => unknown) => selector(library),
}));
vi.mock('@/components/app/SubHeader', () => ({ SubHeader: MockSubHeader }));
vi.mock('@/components/app/SubHeader.tsx', () => ({ SubHeader: MockSubHeader }));
vi.mock('@/components/library/LibraryGate', () => ({
  LibraryGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/components/library/LibraryNav', () => ({
  LibraryNav: () => <nav aria-label="Library sections" />,
}));
vi.mock('@/hooks/usePersistentNavigation', () => ({ usePersistentNavigation: vi.fn() }));
vi.mock('@/components/playlists/playlist-edit-draft.context', () => ({
  PlaylistEditDraftProvider: ({ children }: { children: ReactNode }) => children,
  usePlaylistEditDraft: () => ({ loadError: true }),
}));

function MockSubHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header>
      <h2>{title}</h2>
      {actions}
    </header>
  );
}

type Lazy = ComponentType & { preload?: () => Promise<void> };
const component = (route: unknown) => (route as { component: Lazy }).component;

const LAYOUTS = {
  albums: component(AlbumsRoute),
  artists: component(ArtistsRoute),
  playlists: component(PlaylistsRoute),
};

function renderAt(layout: keyof typeof LAYOUTS, pathname: string) {
  location.pathname = pathname;
  const Layout = LAYOUTS[layout];
  customRender(
    <Suspense>
      <Layout />
    </Suspense>,
  );
}

const addLinks = () => screen.queryAllByRole('link').map((link) => link.textContent);

describe('section headers', () => {
  beforeAll(async () => {
    await Promise.all(Object.values(LAYOUTS).map((layout) => layout.preload?.()));
  }, 30_000);

  beforeEach(() => sessionStorage.clear());

  it.each([
    ['albums', '/app/library/albums', 'Albums', ['New album']],
    ['albums', '/app/library/albums/create', 'New album', []],
    ['albums', '/app/library/albums/al-1', 'Blue', ['Add songs']],
    ['albums', '/app/library/albums/al-1/edit', 'Edit Blue', []],
    ['albums', '/app/library/albums/al-1/add-content', 'Add songs', []],
    ['artists', '/app/library/artists', 'Artists', ['New artist']],
    ['artists', '/app/library/artists/create', 'New artist', []],
    ['artists', '/app/library/artists/ar-1', 'Nina', []],
    ['artists', '/app/library/artists/ar-1/edit', 'Edit Nina', []],
    ['artists', '/app/library/artists/ar-1/add-content', 'New album', []],
    ['playlists', '/app/playlists', 'Playlists', ['New playlist']],
    ['playlists', '/app/playlists/create', 'New playlist', []],
    ['playlists', '/app/playlists/p-1', 'Playlists', []],
  ] as const)('%s: %s', async (layout, pathname, title, links) => {
    renderAt(layout, pathname);

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(addLinks()).toEqual(links);
  });

  it.each(['albums', 'artists'] as const)(
    'offers the library tabs on the %s list',
    async (name) => {
      renderAt(name, `/app/library/${name}`);

      expect(
        await screen.findByRole('navigation', { name: 'Library sections' }),
      ).toBeInTheDocument();
    },
  );

  it('keeps the library tabs off a create form', async () => {
    renderAt('albums', '/app/library/albums/create');

    await screen.findByRole('heading');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
