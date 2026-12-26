import { useLibraryTracksInfinite } from '@/hooks/api/library-tracks/useLibraryTracksInfinite';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { Suspense } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './index';

const { navigate, location } = vi.hoisted(() => ({
  navigate: vi.fn(),
  location: { search: {} as object },
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useSearch: () => location.search,
    useNavigate: () => navigate,
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock('@/hooks/api/library-tracks/useLibraryTracksInfinite', () => ({
  useLibraryTracksInfinite: vi.fn(() => ({
    data: { pages: [{ data: { items: [], total: 0 } }] },
    isPending: false,
    isError: false,
  })),
}));
vi.mock('@/hooks/api/library-tracks/useDeleteLibraryTrack', () => ({
  useDeleteLibraryTrack: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/library/LibraryFilters', () => ({
  GenreFilter: () => null,
  ArtistFilter: () => null,
}));

const Page = (Route as unknown as { component: ComponentType & { preload: () => Promise<void> } })
  .component;

function renderPage() {
  customRender(
    <Suspense>
      <Page />
    </Suspense>,
  );
}

describe('songs page browsing', () => {
  beforeAll(() => Page.preload(), 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    location.search = {};
  });

  it('asks the server for album order by default', async () => {
    renderPage();

    await screen.findByText('No songs in your library.');
    expect(screen.getByRole('link', { name: 'New album' })).toHaveAttribute(
      'href',
      '/app/library/albums/create',
    );
    expect(useLibraryTracksInfinite).toHaveBeenLastCalledWith({
      limit: 100,
      sortBy: 'album',
      sortOrder: 'asc',
      genreId: undefined,
      artistId: undefined,
    });
  });

  it('sends the sort and filters from the URL to the server', async () => {
    location.search = { sort: 'year', order: 'desc', genre: 'g-1', artist: 'a-1' };

    renderPage();

    await screen.findByText('No songs match these filters');
    expect(useLibraryTracksInfinite).toHaveBeenLastCalledWith({
      limit: 100,
      sortBy: 'year',
      sortOrder: 'desc',
      genreId: 'g-1',
      artistId: 'a-1',
    });
  });

  it('clears the filters and keeps the sort', async () => {
    location.search = { sort: 'title', order: 'asc', genre: 'g-1' };
    renderPage();

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Clear filters' }));

    expect(navigate).toHaveBeenLastCalledWith({
      search: { sort: 'title', order: 'asc' },
      replace: true,
    });
  });
});
