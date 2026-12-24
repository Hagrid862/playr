import { ApiError } from '@/lib/api-error';
import { customRender } from '@repo/testing/web';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType, ReactNode } from 'react';
import { Suspense } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './index';

const { playTrack, fetchNextPage, state } = vi.hoisted(() => ({
  playTrack: vi.fn(),
  fetchNextPage: vi.fn(),
  state: {
    tracks: [] as object[],
    albums: [] as object[],
    hasMoreTracks: false,
    failedNextPage: false,
    isPlaceholderData: false,
    artistError: null as Error | null,
    artist: {} as object,
  },
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ id: 'artist-1' }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock('@/hooks/api/library-artists/useLibraryArtist', () => ({
  useLibraryArtist: () => ({
    data: state.artistError ? undefined : { data: { artist: state.artist } },
    error: state.artistError,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/api/library-artists/useDeleteLibraryArtist', () => ({
  useDeleteLibraryArtist: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/api/library-artists/useLibraryArtistAlbumsInfinite', () => ({
  useLibraryArtistAlbumsInfinite: ({ type }: { type: string }) => {
    const items = type === 'album' ? state.albums.map((album) => ({ album })) : [];
    return {
      data: { pages: [{ data: { items, total: items.length } }] },
      isPending: false,
      isError: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    };
  },
}));
vi.mock('@/hooks/api/library-tracks/useLibraryTracksInfinite', () => ({
  useLibraryTracksInfinite: () => ({
    data: { pages: [{ data: { items: state.tracks, total: state.tracks.length } }] },
    isPending: false,
    isPlaceholderData: state.isPlaceholderData,
    isError: state.failedNextPage,
    isFetchNextPageError: state.failedNextPage,
    isFetching: false,
    hasNextPage: state.hasMoreTracks,
    isFetchingNextPage: state.hasMoreTracks && !state.failedNextPage,
    fetchNextPage,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/components/library/MediaCard', () => ({
  MediaCard: ({ title, subtitle }: { title: string; subtitle: string }) => (
    <div data-testid="media-card">
      {title} {subtitle}
    </div>
  ),
}));
vi.mock('@/components/playlists/AddToPlaylistSubmenu', () => ({
  AddToPlaylistSubmenu: () => null,
}));
vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: () => ({ playTrack, addToQueue: vi.fn(), playNext: vi.fn() }),
}));
vi.mock('@/hooks/useCurrentTrack', () => ({
  useCurrentTrack: () => ({ currentTrackId: null, isPlaying: false, resume: vi.fn() }),
}));
vi.mock('@/lib/playback/playback-mappers', () => ({
  zodTrackToPlaybackTrack: (track: { id: string }) => ({ id: track.id }),
}));

const Page = (Route as unknown as { component: ComponentType & { preload: () => Promise<void> } })
  .component;

async function renderPage() {
  customRender(
    <Suspense>
      <Page />
    </Suspense>,
  );
  await screen.findByRole('heading', { name: 'Zdzisława Sośnicka' });
}

const track = (id: string, status: string) => ({
  id,
  title: `Song ${id}`,
  duration: 100,
  artists: [],
  audioFiles: [{ status }],
});

describe('artist page', () => {
  beforeAll(() => Page.preload(), 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    state.tracks = [track('bad', 'failed'), track('good', 'complete')];
    state.albums = [
      { id: 'album-1', name: 'Aleja Gwiazd', releaseDate: new Date('1987-01-01T00:00:00.000Z') },
    ];
    state.hasMoreTracks = false;
    state.failedNextPage = false;
    state.isPlaceholderData = false;
    state.artistError = null;
    state.artist = { id: 'artist-1', name: 'Zdzisława Sośnicka' };
  });

  it('shows the releases, the songs and how many there are', async () => {
    await renderPage();

    expect(screen.getByTestId('media-card')).toHaveTextContent('Aleja Gwiazd 1987');
    expect(screen.getByText('Song good')).toBeInTheDocument();
    expect(screen.getByTestId('detail-header')).toHaveTextContent('1 release');
    expect(screen.getByTestId('detail-header')).toHaveTextContent('2 songs');
  });

  it.each(['Play', 'Shuffle'])('%s covers the songs that have audio', async (name) => {
    await renderPage();

    await userEvent.setup().click(screen.getByRole('button', { name }));

    expect(playTrack).toHaveBeenCalledWith({ id: 'good' }, [{ id: 'good' }]);
  });

  it('waits for every song before "Play"', async () => {
    state.hasMoreTracks = true;

    await renderPage();

    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  });

  it('does not play a partial list and offers to load the rest again', async () => {
    state.hasMoreTracks = true;
    state.failedNextPage = true;

    await renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load all songs.');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(fetchNextPage).toHaveBeenCalled();
  });

  it("does not show another artist's song count while loading", async () => {
    state.isPlaceholderData = true;

    await renderPage();

    expect(screen.getByTestId('detail-header')).not.toHaveTextContent('2 songs');
  });

  it('shows the first ten songs until asked for all', async () => {
    state.tracks = Array.from({ length: 12 }, (_, i) => track(`n${i + 1}`, 'complete'));

    await renderPage();

    expect(screen.queryByText('Song n11')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show all 12 songs' }));
    expect(screen.getByText('Song n12')).toBeInTheDocument();
  });

  it('has empty states for an artist without music', async () => {
    state.tracks = [];
    state.albums = [];

    await renderPage();

    expect(screen.getByText('No albums yet')).toBeInTheDocument();
    expect(screen.getByText('No songs yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  });

  it('shows no favorite button, which artists do not support', async () => {
    await renderPage();

    expect(screen.queryByRole('button', { name: /favorite/i })).not.toBeInTheDocument();
  });

  it('keeps room for a banner only when there is one', async () => {
    await renderPage();
    expect(screen.queryByRole('img', { name: 'Banner' })).not.toBeInTheDocument();

    cleanup();
    state.artist = { ...state.artist, banner: { url: 'https://example.test/banner.jpg' } };
    await renderPage();

    expect(screen.getByRole('img', { name: 'Banner' })).toBeInTheDocument();
  });

  it('leaves out the year of an undated release', async () => {
    state.albums = [{ id: 'album-2', name: 'Bez daty', releaseDate: null }];

    await renderPage();

    expect(screen.getByTestId('media-card')).not.toHaveTextContent('Unknown');
  });

  it('says that a missing artist was not found', async () => {
    state.artistError = new ApiError(404, 'Not Found', {});

    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );

    expect(await screen.findByRole('heading', { name: 'Artist not found' })).toBeInTheDocument();
    expect(screen.queryByText('Add Content')).not.toBeInTheDocument();
  });
});
