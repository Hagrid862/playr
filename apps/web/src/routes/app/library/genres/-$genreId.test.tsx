import { useLibraryGenre } from '@/hooks/api/library-genres/useLibraryGenre';
import { useLibraryAlbumsInfinite } from '@/hooks/api/library-albums/useLibraryAlbumsInfinite';
import { useLibraryTracksInfinite } from '@/hooks/api/library-tracks/useLibraryTracksInfinite';
import { ApiError } from '@/lib/api-error';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { Suspense } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './$genreId';

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ genreId: 'brak' }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock('@/hooks/api/library-genres/useLibraryGenre', () => ({ useLibraryGenre: vi.fn() }));
vi.mock('@/hooks/api/library-albums/useLibraryAlbumsInfinite', () => ({
  useLibraryAlbumsInfinite: vi.fn(),
}));
vi.mock('@/hooks/api/library-tracks/useLibraryTracksInfinite', () => ({
  useLibraryTracksInfinite: vi.fn(),
}));
vi.mock('@/hooks/api/library-tracks/useDeleteLibraryTrack', () => ({
  useDeleteLibraryTrack: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const Page = (Route as unknown as { component: ComponentType & { preload?: () => Promise<void> } })
  .component;

function renderPage() {
  customRender(
    <Suspense>
      <Page />
    </Suspense>,
  );
}

const emptyList = { data: { pages: [{ data: { items: [], total: 0 } }] }, isPending: false };

describe('genre page', () => {
  beforeAll(async () => {
    await Page.preload?.();
  }, 30_000);

  beforeEach(() => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(emptyList as never);
    vi.mocked(useLibraryTracksInfinite).mockReturnValue(emptyList as never);
  });

  it('says that a genre does not exist instead of counting nothing', async () => {
    vi.mocked(useLibraryGenre).mockReturnValue({
      data: undefined,
      error: new ApiError(404, 'Not Found', null),
    } as never);

    renderPage();

    expect(await screen.findByText('Genre not found')).toBeInTheDocument();
    expect(screen.queryByText(/0 albums/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Genres' })).toHaveAttribute(
      'href',
      '/app/library/genres',
    );
  });

  it('counts an existing genre with nothing in it', async () => {
    vi.mocked(useLibraryGenre).mockReturnValue({
      data: { data: { name: 'Jazz' } },
      error: null,
    } as never);

    renderPage();

    expect(await screen.findByText('0 albums • 0 songs')).toBeInTheDocument();
  });
});
