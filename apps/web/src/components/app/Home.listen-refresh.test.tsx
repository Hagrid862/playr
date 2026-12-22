import { REFRESH_ATTEMPT_DELAYS_MS } from '@/hooks/api/library/useListenHistorySync';
import { getListenHistory } from '@/hooks/api/library/requests/getListenHistory';
import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { useLibrary } from '@/hooks/api/library/useLibrary';
import { bumpListenHistoryRefresh } from '@/lib/playback/listen-history-refresh';
import { useAuthStore } from '@/stores/auth.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { customRender } from '@repo/testing/web';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Home } from './Home';
import { buildCurrentTrack, buildHistoryPage } from './test-utils/listen-history-fixtures';

vi.mock('@/hooks/api/library/requests/getListenHistory');
vi.mock('@/hooks/api/library-albums/useLibraryAlbums');
vi.mock('@/hooks/api/library-artists/useLibraryArtists');
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylists');
vi.mock('@/hooks/api/library-tracks/useLibraryTracks');
vi.mock('@/hooks/api/library/useLibrary');
vi.mock('@/stores/auth.store');

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: vi.fn(() => vi.fn()),
}));

const emptyLibrary = { data: { data: { items: [] } }, isLoading: false };

/** Home with the real history hooks and player store: only the network layer is mocked. */
describe('Home Recently Played refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const auth = { user: { firstName: 'Test' }, isAuthenticated: true };
    vi.mocked(useAuthStore).mockImplementation(((selector?: (state: typeof auth) => unknown) =>
      selector ? selector(auth) : auth) as unknown as typeof useAuthStore);
    vi.mocked(useLibrary).mockReturnValue({ data: {}, isPending: false, error: null } as never);
    vi.mocked(useLibraryAlbums).mockReturnValue(emptyLibrary as never);
    vi.mocked(useLibraryArtists).mockReturnValue(emptyLibrary as never);
    vi.mocked(useLibraryPlaylists).mockReturnValue(emptyLibrary as never);
    vi.mocked(useLibraryTracks).mockReturnValue(emptyLibrary as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a listen that the API records after the first refresh already answered', async () => {
    const before = buildHistoryPage(['a'], { listenIdPrefix: 'before' });
    const after = buildHistoryPage(['b', 'a'], { listenIdPrefix: 'after' });
    vi.mocked(getListenHistory)
      .mockReset()
      .mockResolvedValueOnce(before) // initial load
      .mockResolvedValueOnce(before) // refresh 1: listen not saved yet
      .mockResolvedValue(after); // refresh 2: listen saved

    customRender(<Home />);
    expect(await screen.findByText('Song a')).toBeInTheDocument();
    expect(screen.queryByText('Song b')).not.toBeInTheDocument();

    // Home stays mounted; only the player reports that a track started.
    act(() => {
      // Playing, so Home does not also offer the track under "Continue listening".
      usePlayerStore.setState({ currentTrack: buildCurrentTrack('b'), isPlaying: true });
      bumpListenHistoryRefresh();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_ATTEMPT_DELAYS_MS[0]);
    });
    expect(screen.queryByText('Song b')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_ATTEMPT_DELAYS_MS[1]);
    });
    expect(await screen.findByText('Song b')).toBeInTheDocument();
  });
});
