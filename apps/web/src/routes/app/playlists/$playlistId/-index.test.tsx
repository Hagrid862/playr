import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType, ReactNode } from 'react';
import { Suspense } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { Route } from './index';

const { playTrack, detail, failedQuery, refetch, removeTrack } = vi.hoisted(() => {
  // As the API sends it: playlist tracks come without `audioFiles`
  const row = (id: string) => ({
    track: { id, title: `Song ${id}`, duration: 100, artists: [] },
  });

  return {
    playTrack: vi.fn(),
    refetch: vi.fn(),
    removeTrack: vi.fn(),
    failedQuery: { error: null as Error | null },
    detail: {
      id: 'playlist-1',
      name: 'Road Trip',
      systemRole: null,
      totalTracks: 2,
      tracks: [row('first'), row('second')] as {
        track: ReturnType<typeof row>['track'] & { audioFiles?: { status: string }[] };
      }[],
    },
  };
});

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ playlistId: 'playlist-1' }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock('@/hooks/api/library-playlists', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });
  return {
    useLibraryPlaylistDetail: () =>
      failedQuery.error
        ? { data: undefined, isLoading: false, isError: true, error: failedQuery.error, refetch }
        : { data: { data: detail }, isLoading: false, isError: false, error: null, refetch },
    useLibraryPlaylistPins: () => ({ data: { data: [] } }),
    useDeleteLibraryPlaylist: mutation,
    useSortPlaylistTracks: mutation,
    useRemovePlaylistTrack: () => ({ mutateAsync: removeTrack, isPending: false }),
    usePinPlaylist: mutation,
    useUnpinPlaylist: mutation,
  };
});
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
    <Suspense>
      <Page />
    </Suspense>,
  );
  await screen.findByRole('heading', { name: 'Road Trip' });
}

// The route component is code-split: load its chunk before the first render.
beforeAll(() => Page.preload(), 30_000);

describe('playlist page playback', () => {
  const rows = [...detail.tracks];

  beforeEach(() => {
    vi.clearAllMocks();
    detail.tracks = rows;
  });

  const queue = [{ id: 'first' }, { id: 'second' }];

  it('plays every track of the playlist from the top', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('button', { name: 'Play' }));

    expect(playTrack).toHaveBeenCalledWith(queue[0], queue);
  });

  it('shuffles every track of the playlist', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('button', { name: 'Shuffle' }));

    const [first, list] = playTrack.mock.calls[0]!;
    expect(list).toHaveLength(2);
    expect(list).toEqual(expect.arrayContaining(queue));
    expect(first).toEqual(list[0]);
  });

  it('queues the rest of the playlist when a row is clicked', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByText('Song second'));

    expect(playTrack).toHaveBeenCalledWith(queue[1], queue);
  });

  it('removes a track through the menu of its row', async () => {
    const user = userEvent.setup();
    await renderPage();

    fireEvent.contextMenu(screen.getByText('Song second'));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove from playlist' }));

    expect(removeTrack).toHaveBeenCalledExactlyOnceWith({
      playlistId: 'playlist-1',
      trackId: 'second',
    });
    expect(playTrack).not.toHaveBeenCalled();
  });

  it.each(['failed', 'processing'])('leaves a track with %s audio out of Play', async (status) => {
    const user = userEvent.setup();
    detail.tracks = [{ track: { ...rows[0]!.track, audioFiles: [{ status }] } }, rows[1]!];
    await renderPage();

    await user.click(screen.getByRole('button', { name: 'Play' }));

    expect(playTrack).toHaveBeenCalledWith(queue[1], [queue[1]]);
  });
});

describe('playlist page without a playlist', () => {
  beforeEach(() => vi.clearAllMocks());

  afterEach(() => {
    failedQuery.error = null;
  });

  async function renderFailedPage(error: Error, title: string) {
    failedQuery.error = error;
    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to playlists' })).toBeInTheDocument();
  }

  it('says a missing playlist is gone and offers a way back', async () => {
    await renderFailedPage(new ApiError(404, 'Not Found', {}), 'Playlist not found');

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('offers a retry after any other failure', async () => {
    await renderFailedPage(new Error('Network down'), 'Could not load playlist');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));

    expect(refetch).toHaveBeenCalledOnce();
  });
});

describe('deleting a playlist', () => {
  it('confirms with a destructive button', async () => {
    const user = userEvent.setup();
    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );

    await user.click(await screen.findByRole('button', { name: 'Playlist actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

    const confirm = await screen.findByRole('button', { name: 'Delete' });
    expect(confirm).toHaveAttribute('data-variant', 'destructive');
    expect(confirm).not.toHaveClass('bg-primary');
  });
});
