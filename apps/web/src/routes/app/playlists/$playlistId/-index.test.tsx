import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType, ReactNode } from 'react';
import { Suspense } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './index';

const { playTrack, detail } = vi.hoisted(() => {
  // As the API sends it: playlist tracks come without `audioFiles`
  const row = (id: string) => ({
    track: { id, title: `Song ${id}`, duration: 100, artists: [] },
  });

  return {
    playTrack: vi.fn(),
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
    useLibraryPlaylistDetail: () => ({ data: { data: detail }, isLoading: false }),
    useLibraryPlaylistPins: () => ({ data: { data: [] } }),
    useDeleteLibraryPlaylist: mutation,
    useSortPlaylistTracks: mutation,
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

describe('playlist page playback', () => {
  // The route component is code-split: load its chunk before the first render.
  beforeAll(() => Page.preload(), 30_000);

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

  it.each(['failed', 'processing'])('leaves a track with %s audio out of Play', async (status) => {
    const user = userEvent.setup();
    detail.tracks = [{ track: { ...rows[0]!.track, audioFiles: [{ status }] } }, rows[1]!];
    await renderPage();

    await user.click(screen.getByRole('button', { name: 'Play' }));

    expect(playTrack).toHaveBeenCalledWith(queue[1], [queue[1]]);
  });
});
