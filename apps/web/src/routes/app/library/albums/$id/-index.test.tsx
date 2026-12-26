import { TooltipProvider } from '@/components/ui/tooltip';
import { ApiError } from '@/lib/api-error';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType, ReactNode } from 'react';
import { Suspense } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './index';

const { playTrack, album, failedQuery } = vi.hoisted(() => {
  const track = (id: string, trackNumber: number, status: string) => ({
    id,
    title: `Song ${id}`,
    trackNumber,
    diskNumber: 1,
    duration: 100,
    artists: [],
    audioFiles: [{ status }],
  });

  return {
    playTrack: vi.fn(),
    failedQuery: { error: null as Error | null },
    album: {
      id: 'album-1',
      name: 'Night Drive',
      type: 'album',
      releaseDate: new Date('2019-01-01T00:00:00.000Z'),
      artists: [],
      genres: [],
      tracks: [track('bad', 1, 'failed'), track('good', 2, 'complete')],
    },
  };
});

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ id: 'album-1' }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock('@/hooks/api/library-albums/useLibraryAlbum', () => ({
  useLibraryAlbum: () =>
    failedQuery.error
      ? { data: undefined, error: failedQuery.error, refetch: vi.fn() }
      : { data: { data: album }, error: null, refetch: vi.fn() },
}));
vi.mock('@/hooks/api/library-albums/useDeleteLibraryAlbum', () => ({
  useDeleteLibraryAlbum: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/api/library-tracks/useDeleteLibraryTrack', () => ({
  useDeleteLibraryTrack: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/useAlbumLibraryActions', () => ({
  useAlbumLibraryActions: () => ({ toggleAlbumFavorites: vi.fn(), shareAlbum: vi.fn() }),
}));
vi.mock('@/components/playlists/AddAlbumToPlaylistDropdownSubmenu', () => ({
  AddAlbumToPlaylistDropdownSubmenu: () => null,
}));
vi.mock('@/components/playlists/AddToPlaylistSubmenu', () => ({
  AddToPlaylistSubmenu: () => null,
}));
vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: () => ({ playTrack, addToQueue: vi.fn(), playNext: vi.fn() }),
}));
vi.mock('@/lib/playback/playback-mappers', () => ({
  zodTrackToPlaybackTrack: (track: { id: string }) => ({ id: track.id }),
}));

const Page = (Route as unknown as { component: ComponentType & { preload: () => Promise<void> } })
  .component;

async function renderPage() {
  customRender(
    <TooltipProvider>
      <Suspense>
        <Page />
      </Suspense>
    </TooltipProvider>,
  );
  await screen.findByRole('heading', { name: 'Night Drive' });
}

// The route component is code-split: load its chunk before the first render.
beforeAll(() => Page.preload(), 30_000);

describe('album page playback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['Play', 'Shuffle'])('leaves tracks that failed to process out of %s', async (name) => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('button', { name }));

    expect(playTrack).toHaveBeenCalledWith({ id: 'good' }, [{ id: 'good' }]);
  });

  it('shows the year, the number of songs and the total length', async () => {
    await renderPage();

    const header = screen.getByTestId('detail-header');
    expect(header).toHaveTextContent('2019');
    expect(header).toHaveTextContent('2 songs');
    expect(header).toHaveTextContent('3 min');
  });
});

describe('album page without an album', () => {
  afterEach(() => {
    failedQuery.error = null;
  });

  it('says that a missing album was not found', async () => {
    failedQuery.error = new ApiError(404, 'Not Found', {});

    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );

    expect(await screen.findByRole('heading', { name: 'Album not found' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
