/**
 * Home against the real TanStack Query, for states that only the query lifecycle produces:
 * offline (paused) queries and refetches on window focus. Only the requests are mocked.
 */
import { getLibraryAlbums } from '@/hooks/api/library-albums/requests/getLibraryAlbums';
import { getLibraryArtists } from '@/hooks/api/library-artists/requests/getLibraryArtists';
import { getLibraryPlaylists } from '@/hooks/api/library-playlists/requests/getLibraryPlaylists';
import { getLibraryTracks } from '@/hooks/api/library-tracks/requests/getLibraryTracks';
import { createLibrary } from '@/hooks/api/library/requests/createLibrary';
import { getListenHistory } from '@/hooks/api/library/requests/getListenHistory';
import { getLibrary } from '@/hooks/api/library/requests/getLibrary';
import { ApiError } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';
import { useLibraryStore } from '@/stores/library.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { customRender } from '@repo/testing/web';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Home } from './Home';

vi.mock('@/hooks/api/library-albums/requests/getLibraryAlbums');
vi.mock('@/hooks/api/library-artists/requests/getLibraryArtists');
vi.mock('@/hooks/api/library-playlists/requests/getLibraryPlaylists');
vi.mock('@/hooks/api/library-tracks/requests/getLibraryTracks');
vi.mock('@/hooks/api/library/requests/createLibrary');
vi.mock('@/hooks/api/library/requests/getLibrary');
vi.mock('@/hooks/api/library/requests/getListenHistory');
vi.mock('@/stores/auth.store');
vi.mock('@/stores/library.store');
vi.mock('@/stores/player-store/player.store');

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: vi.fn(() => vi.fn()),
}));

const library = { data: { id: 'lib' } };
const emptyList = { data: { items: [] } };
const emptyHistory = { data: { items: [], total: 0, page: 1, limit: 50 } };
const track = { id: 't1', title: 'Cached song', artists: [], albumId: 'a1' };

const listRequests = [getLibraryPlaylists, getLibraryAlbums, getLibraryArtists, getLibraryTracks];

function answer<T>(request: (...args: never[]) => Promise<T>, value: unknown) {
  vi.mocked(request).mockResolvedValue(value as T);
}

function createClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** Leaves the window and comes back, which refetches stale queries. */
async function refocus() {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    // TanStack Query notifies observers on a timer; without waiting nothing has re-rendered yet.
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe('Home with real queries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(useAuthStore).mockImplementation((selector) =>
      selector({ user: { firstName: 'Test' }, isAuthenticated: true } as never),
    );
    vi.mocked(useLibraryStore).mockImplementation((selector) =>
      selector({
        setLibraryId: vi.fn(),
        setPrivateAlbums: vi.fn(),
        setPrivateArtists: vi.fn(),
      } as never),
    );
    // The history sync reads the whole store, without a selector.
    const player = { currentTrack: null, isPlaying: false, playbackVersion: 0 };
    vi.mocked(usePlayerStore).mockImplementation(((selector?: (state: never) => unknown) =>
      selector ? selector(player as never) : player) as typeof usePlayerStore);

    answer(getLibrary, library);
    answer(getListenHistory, emptyHistory);
    listRequests.forEach((request) => answer<unknown>(request, emptyList));
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  });

  it('reports a failure instead of loading forever when opened offline', async () => {
    onlineManager.setOnline(false);
    customRender(<Home />, { queryClient: createClient() });

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your library");
    expect(getLibrary).not.toHaveBeenCalled();

    act(() => onlineManager.setOnline(true));

    expect(await screen.findByText('Import your first music')).toBeInTheDocument();
  });

  it('reports lists that are paused offline instead of hiding their sections', async () => {
    const queryClient = createClient();
    queryClient.setQueryData(['library'], library);
    onlineManager.setOnline(false);
    customRender(<Home />, { queryClient });

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your library");

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your library");

    act(() => onlineManager.setOnline(true));

    expect(await screen.findByText('Import your first music')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows what is cached and marks only the missing lists when offline', () => {
    const queryClient = createClient();
    queryClient.setQueryData(['library'], library);
    queryClient.setQueryData(['library', 'tracks', 1, 12, undefined, undefined, 'addedAt:desc'], {
      data: { items: [track] },
    });
    onlineManager.setOnline(false);
    customRender(<Home />, { queryClient });

    expect(screen.getByText('Cached song')).toBeInTheDocument();
    expect(screen.getByText("Couldn't load your albums.")).toBeInTheDocument();
    expect(screen.getByText("Couldn't load your playlists.")).toBeInTheDocument();
  });

  it('keeps the create-library panel, its error and focus across a window refocus', async () => {
    vi.mocked(getLibrary).mockRejectedValueOnce(new ApiError(404, 'Not Found', null));
    vi.mocked(getLibrary).mockReturnValue(new Promise(() => {}));
    vi.mocked(createLibrary).mockRejectedValue(new ApiError(500, 'Server Error', null));
    customRender(<Home />, { queryClient: createClient() });

    fireEvent.click(await screen.findByRole('button', { name: 'Create Library' }));
    await screen.findByText(/Couldn't create your library/);
    const button = screen.getByRole('button', { name: 'Create Library' });
    button.focus();

    await refocus();

    expect(getLibrary).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Create Library' })).toBe(button);
    expect(button).toHaveFocus();
    expect(screen.getByText(/Couldn't create your library/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    listRequests.forEach((request) => expect(request).not.toHaveBeenCalled());
  });

  it('keeps a failed list, its button and focus across a window refocus', async () => {
    vi.mocked(getLibraryTracks).mockRejectedValueOnce(new ApiError(500, 'Server Error', null));
    vi.mocked(getLibraryTracks).mockReturnValue(new Promise(() => {}));
    customRender(<Home />, { queryClient: createClient() });

    const button = await screen.findByRole('button', { name: 'Try again to load songs' });
    button.focus();

    await refocus();

    expect(getLibraryTracks).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Try again to load songs' })).toBe(button);
    expect(button).toHaveFocus();
    expect(screen.getByText("Couldn't load your songs.")).toBeInTheDocument();
    expect(screen.queryByText('Loading songs…')).not.toBeInTheDocument();

    fireEvent.click(button);

    expect(screen.getByText('Loading songs…')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your songs.")).not.toBeInTheDocument();
  });

  it('keeps the page error and focus across a window refocus when every list failed', async () => {
    listRequests.forEach((request: () => Promise<unknown>) => {
      vi.mocked(request).mockRejectedValueOnce(new ApiError(500, 'Server Error', null));
      vi.mocked(request).mockReturnValue(new Promise(() => {}));
    });
    customRender(<Home />, { queryClient: createClient() });

    const button = await screen.findByRole('button', { name: 'Try again' });
    button.focus();

    await refocus();

    listRequests.forEach((request) => expect(request).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Try again' })).toBe(button);
    expect(button).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your library");

    fireEvent.click(button);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Loading songs…')).toBeInTheDocument();
  });

  it('asks for the newest artists and albums, so a new one shows with more than 12 (PLA-44)', async () => {
    // Like the API: sorts the whole library before cutting the page, and only when asked to.
    const firstPage = (kind: 'artist' | 'album', sortOrder?: string) => {
      const oldestFirst = Array.from({ length: 13 }, (_, i) => ({
        [`${kind}Id`]: `${kind}-${i + 1}`,
        [kind]: { id: `${kind}-${i + 1}`, name: `${kind} number ${i + 1}`, artists: [] },
      }));
      const sorted = sortOrder === 'desc' ? [...oldestFirst].reverse() : oldestFirst;
      return { data: { items: sorted.slice(0, 12) } } as never;
    };
    vi.mocked(getLibraryArtists).mockImplementation(async (_page, _limit, sort) =>
      firstPage('artist', sort?.sortOrder),
    );
    vi.mocked(getLibraryAlbums).mockImplementation(async (params) =>
      firstPage('album', params?.sortOrder),
    );
    customRender(<Home />, { queryClient: createClient() });

    expect(await screen.findByText('artist number 13')).toBeInTheDocument();
    expect(await screen.findByText('album number 13')).toBeInTheDocument();
    expect(screen.queryByText('artist number 1')).not.toBeInTheDocument();
    expect(screen.queryByText('album number 1')).not.toBeInTheDocument();
  });

  it('keeps the lists mounted while a failed library request is refetched', async () => {
    vi.mocked(getLibrary).mockRejectedValueOnce(new ApiError(500, 'Server Error', null));
    vi.mocked(getLibrary).mockReturnValue(new Promise(() => {}));
    answer(getLibraryTracks, { data: { items: [track] } });
    customRender(<Home />, { queryClient: createClient() });

    const song = await screen.findByText('Cached song');

    await refocus();

    expect(getLibrary).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Cached song')).toBe(song);
    expect(screen.queryByText('Loading your library…')).not.toBeInTheDocument();
  });
});
