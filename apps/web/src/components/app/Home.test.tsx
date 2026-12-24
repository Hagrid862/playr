import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { useCreateLibrary } from '@/hooks/api/library/useCreateLibrary';
import { useListenHistoryInfinite } from '@/hooks/api/library/useListenHistoryInfinite';
import { useListenHistorySync } from '@/hooks/api/library/useListenHistorySync';
import { useLibrary } from '@/hooks/api/library/useLibrary';
import { ApiError } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { PlaylistSystemRole } from '@repo/contracts';
import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Home } from './Home';
import { buildHistoryPage, buildHistoryTrack } from './test-utils/listen-history-fixtures';

vi.mock('@/hooks/api/library-albums/useLibraryAlbums');
vi.mock('@/hooks/api/library-artists/useLibraryArtists');
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylists');
vi.mock('@/hooks/api/library-tracks/useLibraryTracks');
vi.mock('@/hooks/api/library/useLibrary');
vi.mock('@/hooks/api/library/useCreateLibrary');
vi.mock('@/hooks/api/library/useListenHistoryInfinite');
vi.mock('@/hooks/api/library/useListenHistorySync');
vi.mock('@/stores/auth.store');
vi.mock('@/stores/player-store/player.store');

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    'aria-label': ariaLabel,
  }: {
    children: ReactNode;
    to: string;
    'aria-label'?: string;
  }) => (
    <a href={to} aria-label={ariaLabel}>
      {children}
    </a>
  ),
  useNavigate: vi.fn(() => vi.fn()),
}));

const track = {
  id: 't1',
  title: 'Song 1',
  trackId: 't1',
  albumId: 'a1',
  artists: [{ id: 'art1', name: 'Artist 1' }],
  album: { id: 'a1', name: 'Album 1', cover: { url: 'cover.jpg' } },
  duration: 180,
};

const favorites = {
  id: 'fav',
  name: 'Favorite songs',
  trackCount: 0,
  systemRole: PlaylistSystemRole.favorites,
  pinned: false,
};

const userPlaylist = (id: string, name: string, pinned = false) => ({
  id,
  name,
  trackCount: 3,
  systemRole: null,
  pinned,
});

type ListHook =
  | typeof useLibraryAlbums
  | typeof useLibraryArtists
  | typeof useLibraryPlaylists
  | typeof useLibraryTracks;

const refetch = vi.fn();
const refetchHistory = vi.fn();

function mockList(hook: ListHook, state: 'loading' | 'error' | unknown[]) {
  vi.mocked(hook as typeof useLibraryTracks).mockReturnValue({
    data: Array.isArray(state) ? { data: { items: state } } : undefined,
    isPending: state === 'loading' || state === 'error' ? state === 'loading' : false,
    isPaused: false,
    isError: state === 'error',
    isFetching: state === 'loading',
    isFetchedAfterMount: state !== 'loading',
    refetch,
  } as unknown as ReturnType<typeof useLibraryTracks>);
}

function mockLibrary(state: { data?: unknown; error?: Error; isPending?: boolean }) {
  vi.mocked(useLibrary).mockReturnValue({
    isPending: false,
    isPaused: false,
    error: null,
    isError: !!state.error,
    refetch,
    ...state,
  } as unknown as ReturnType<typeof useLibrary>);
}

function mockHistory(state: {
  trackIds?: string[];
  isLoading?: boolean;
  isError?: boolean;
  error?: Error;
}) {
  const { trackIds, ...rest } = state;
  vi.mocked(useListenHistoryInfinite).mockReturnValue({
    data: trackIds ? { pages: [buildHistoryPage(trackIds)], pageParams: [1] } : undefined,
    isLoading: false,
    refetch: refetchHistory,
    ...rest,
  } as unknown as ReturnType<typeof useListenHistoryInfinite>);
}

describe('Home', () => {
  const playTrack = vi.fn();
  const togglePlay = vi.fn();
  const createLibrary = vi.fn();
  let player: Record<string, unknown>;
  let auth: { user: { firstName: string } | null; isAuthenticated: boolean };

  beforeEach(() => {
    vi.clearAllMocks();
    player = { playTrack, togglePlay, currentTrack: null, isPlaying: false, playbackVersion: 3 };
    auth = { user: { firstName: 'Test' }, isAuthenticated: true };

    vi.mocked(useAuthStore).mockImplementation((selector) => selector(auth as never));
    vi.mocked(usePlayerStore).mockImplementation((selector) => selector(player as never));
    vi.mocked(useCreateLibrary).mockReturnValue({
      mutate: createLibrary,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCreateLibrary>);

    mockLibrary({ data: { data: { id: 'lib' } } });
    mockList(useLibraryPlaylists, []);
    mockList(useLibraryAlbums, []);
    mockList(useLibraryArtists, []);
    mockList(useLibraryTracks, []);
    mockHistory({});
  });

  it('renders greeting with user name', () => {
    customRender(<Home />);
    expect(screen.getByRole('heading', { name: /Good .*, Test/ })).toBeInTheDocument();
  });

  it('requests nothing for guests', () => {
    auth = { user: null, isAuthenticated: false };
    customRender(<Home />);

    expect(screen.getByRole('heading', { name: /Good .*, Guest/ })).toBeInTheDocument();
    expect(useLibrary).not.toHaveBeenCalled();
    expect(useLibraryTracks).not.toHaveBeenCalled();
    expect(useListenHistoryInfinite).not.toHaveBeenCalled();
  });

  it('waits for the library before requesting lists', () => {
    mockLibrary({ isPending: true });
    customRender(<Home />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your library…');
    expect(useLibraryTracks).not.toHaveBeenCalled();
  });

  it('offers to create a library when the account has none', () => {
    mockLibrary({ error: new ApiError(404, 'Not Found', null) });
    customRender(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Create Library' }));

    expect(createLibrary).toHaveBeenCalledWith({});
    // The pressed button gets disabled and replaced; focus must not end up on the body.
    expect(screen.getByRole('heading', { name: /Good .*, Test/ })).toHaveFocus();
    expect(screen.queryByText('Import your first music')).not.toBeInTheDocument();
    expect(useLibraryTracks).not.toHaveBeenCalled();
  });

  it('reports a failed library creation', () => {
    mockLibrary({ error: new ApiError(404, 'Not Found', null) });
    vi.mocked(useCreateLibrary).mockReturnValue({
      mutate: createLibrary,
      isPending: false,
      isError: true,
    } as unknown as ReturnType<typeof useCreateLibrary>);
    customRender(<Home />);

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't create your library");
    expect(screen.getByRole('button', { name: 'Create Library' })).toBeEnabled();
  });

  it('offers the first import for an empty library, without the empty Favorites card', () => {
    mockList(useLibraryPlaylists, [favorites]);
    customRender(<Home />);

    expect(screen.getByRole('link', { name: 'Import music' })).toHaveAttribute(
      'href',
      '/app/library/albums/create',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Favorite songs')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /View all/ })).not.toBeInTheDocument();
  });

  it('does not offer the import from a cached answer while it is being refetched', () => {
    vi.mocked(useLibraryTracks).mockReturnValue({
      data: { data: { items: [] } },
      isPending: false,
      isPaused: false,
      isError: false,
      isFetching: true,
      isFetchedAfterMount: false,
      refetch,
    } as unknown as ReturnType<typeof useLibraryTracks>);
    mockList(useLibraryPlaylists, [favorites]);
    customRender(<Home />);

    expect(screen.getByText('Loading your library…')).toBeInTheDocument();
    expect(screen.queryByText('Import your first music')).not.toBeInTheDocument();
    expect(screen.queryByText('Favorite songs')).not.toBeInTheDocument();
  });

  it('keeps focus in the section after retrying it, even when it comes back empty', () => {
    mockList(useLibraryTracks, [track]);
    mockList(useLibraryAlbums, 'error');
    const { rerender } = customRender(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Try again to load albums' }));
    const heading = screen.getByRole('heading', { name: 'Your Albums' });
    expect(heading).toHaveFocus();

    mockList(useLibraryAlbums, 'loading');
    rerender(<Home />);
    expect(heading).toHaveFocus();

    mockList(useLibraryAlbums, []);
    rerender(<Home />);
    expect(heading).toHaveFocus();
    expect(screen.getByText('No albums yet.')).toBeInTheDocument();
  });

  it('moves focus to the greeting when the whole page is retried', () => {
    mockList(useLibraryPlaylists, 'error');
    mockList(useLibraryAlbums, 'error');
    mockList(useLibraryArtists, 'error');
    mockList(useLibraryTracks, 'error');
    customRender(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('shows one page-level error with a retry when every list fails', () => {
    mockList(useLibraryPlaylists, 'error');
    mockList(useLibraryAlbums, 'error');
    mockList(useLibraryArtists, 'error');
    mockList(useLibraryTracks, 'error');
    customRender(<Home />);

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your library");
    expect(screen.queryByText('Import your first music')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(4);
  });

  it('also asks for the listen history again from the page-level retry', () => {
    mockList(useLibraryPlaylists, 'error');
    mockList(useLibraryAlbums, 'error');
    mockList(useLibraryArtists, 'error');
    mockList(useLibraryTracks, 'error');
    mockHistory({ isError: true });
    customRender(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetchHistory).toHaveBeenCalledTimes(1);
  });

  it('also retries the library request when it failed with something else than 404', () => {
    mockLibrary({ error: new ApiError(500, 'Server Error', null) });
    mockList(useLibraryPlaylists, 'error');
    mockList(useLibraryAlbums, 'error');
    mockList(useLibraryArtists, 'error');
    mockList(useLibraryTracks, 'error');
    customRender(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(5);
  });

  it('retries only the section that failed and keeps the rest', () => {
    mockList(useLibraryTracks, [track]);
    mockList(useLibraryAlbums, 'error');
    customRender(<Home />);

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your albums.");
    expect(screen.getByText('Song 1')).toBeInTheDocument();
    expect(screen.queryByText('Import your first music')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again to load albums' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps loaded cards when a background refetch fails', () => {
    vi.mocked(useLibraryTracks).mockReturnValue({
      data: { data: { items: [track] } },
      isPending: false,
      isPaused: false,
      isError: true,
      refetch,
    } as unknown as ReturnType<typeof useLibraryTracks>);
    customRender(<Home />);

    expect(screen.getByText('Song 1')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders loading skeletons per section', () => {
    mockList(useLibraryAlbums, 'loading');
    customRender(<Home />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading albums…');
  });

  it('limits cards for a large library and links to every full list, in order', () => {
    const many = Array.from({ length: 30 }, (_, i) => i);
    mockList(
      useLibraryPlaylists,
      many.map((i) => userPlaylist(`p${i}`, `Playlist ${i}`)),
    );
    mockList(
      useLibraryAlbums,
      many.map((i) => ({ albumId: `a${i}`, album: { name: `Album ${i}`, artists: [] } })),
    );
    mockList(
      useLibraryTracks,
      many.map((i) => ({ ...track, id: `t${i}`, title: `Song ${i}` })),
    );
    mockList(
      useLibraryArtists,
      many.map((i) => ({ artistId: `r${i}`, artist: { name: `Band ${i}` } })),
    );
    customRender(<Home />);

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Your Playlists',
      'Your Albums',
      'Recently Added Songs',
      'Your Artists',
    ]);
    for (const [noun, href] of [
      ['playlists', '/app/playlists'],
      ['albums', '/app/library/albums'],
      ['songs', '/app/library/songs'],
      ['artists', '/app/library/artists'],
    ]) {
      expect(screen.getByRole('link', { name: `View all ${noun}` })).toHaveAttribute('href', href);
    }
    expect(screen.getByText('Song 11')).toBeInTheDocument();
    expect(screen.queryByText('Song 12')).not.toBeInTheDocument();
    expect(screen.queryByText('Import your first music')).not.toBeInTheDocument();
  });

  it('shows only pinned playlists and Favorites when something is pinned', () => {
    mockList(useLibraryTracks, [track]);
    mockList(useLibraryPlaylists, [
      favorites,
      userPlaylist('p1', 'Road trip', true),
      userPlaylist('p2', 'Unpinned mix'),
    ]);
    customRender(<Home />);

    expect(screen.getByRole('heading', { name: 'Favorites & Pinned' })).toBeInTheDocument();
    expect(screen.getByText('Favorite songs')).toBeInTheDocument();
    expect(screen.getByText('Road trip')).toBeInTheDocument();
    expect(screen.queryByText('Unpinned mix')).not.toBeInTheDocument();
  });

  it('lists songs by the date they were added and plays one on click', () => {
    mockList(useLibraryTracks, [track]);
    customRender(<Home />);

    expect(useLibraryTracks).toHaveBeenCalledWith({
      limit: 12,
      sortBy: 'addedAt',
      sortOrder: 'desc',
    });
    expect(screen.getByRole('heading', { name: 'Recently Added Songs' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Song 1'));

    expect(playTrack).toHaveBeenCalled();
  });

  describe('Recently Played', () => {
    it('shows listened tracks after playlists and plays one on click', () => {
      mockList(useLibraryPlaylists, [userPlaylist('p1', 'My Playlist')]);
      mockList(useLibraryTracks, [track]);
      mockHistory({ trackIds: ['t1'] });
      customRender(<Home />);

      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'Your Playlists',
        'Recently Played',
        'Recently Added Songs',
      ]);
      fireEvent.click(screen.getByText('Song t1'));

      expect(playTrack).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
      expect(useListenHistoryInfinite).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: true }),
      );
      expect(useListenHistorySync).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }));
      expect(
        screen.queryByRole('link', { name: 'View all recently played songs' }),
      ).not.toBeInTheDocument();
    });

    it('is hidden when there is no history', () => {
      mockHistory({ trackIds: [] });
      customRender(<Home />);

      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });

    it('does not load history without a known account', () => {
      auth = { user: null, isAuthenticated: true };
      customRender(<Home />);

      expect(useListenHistoryInfinite).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: false }),
      );
    });

    it('lists each track once, newest first', () => {
      mockHistory({ trackIds: ['t1', 't2', 't1', 't3', 't2'] });
      customRender(<Home />);

      const titles = screen.getAllByText(/^Song t\d+$/).map((el) => el.textContent);
      expect(titles).toEqual(['Song t1', 'Song t2', 'Song t3']);
    });

    it('shows at most 12 tracks', () => {
      mockHistory({ trackIds: Array.from({ length: 20 }, (_, i) => `t${i + 1}`) });
      customRender(<Home />);

      expect(screen.getAllByText(/^Song t\d+$/)).toHaveLength(12);
      expect(screen.queryByText('Song t13')).not.toBeInTheDocument();
    });

    it('keeps the other sections when history fails to load', () => {
      mockHistory({ isError: true, error: new Error('boom') });
      mockList(useLibraryTracks, [buildHistoryTrack('added')]);
      mockList(useLibraryPlaylists, [userPlaylist('p1', 'My Playlist')]);
      customRender(<Home />);

      expect(screen.getByText('Recently Added Songs')).toBeInTheDocument();
      expect(screen.getByText('Your Playlists')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });
  });

  describe('continue listening', () => {
    const currentTrack = { title: 'Paused song', artists: ['Artist 1'], albumArt: null };

    it('resumes the paused track', () => {
      player.currentTrack = currentTrack;
      customRender(<Home />);

      fireEvent.click(screen.getByRole('button', { name: 'Resume Paused song' }));

      expect(togglePlay).toHaveBeenCalled();
    });

    it('stays in place once playback resumes', () => {
      player.currentTrack = currentTrack;
      const { rerender } = customRender(<Home />);

      player.isPlaying = true;
      rerender(<Home />);

      expect(screen.getByRole('button', { name: 'Pause Paused song' })).toBeInTheDocument();
    });

    it('goes away once another device plays, and stays away', () => {
      player.currentTrack = currentTrack;
      player.localPlaybackDeviceId = 'here';
      const { rerender } = customRender(<Home />);
      expect(screen.getByRole('button', { name: 'Resume Paused song' })).toBeInTheDocument();

      player.activeDeviceId = 'elsewhere';
      player.isPlaying = true;
      rerender(<Home />);
      expect(screen.queryByText('Continue listening')).not.toBeInTheDocument();

      player.isPlaying = false;
      rerender(<Home />);
      expect(screen.queryByText('Continue listening')).not.toBeInTheDocument();
    });

    it('stays when this device is the one playing', () => {
      player.currentTrack = currentTrack;
      player.localPlaybackDeviceId = 'here';
      const { rerender } = customRender(<Home />);

      player.activeDeviceId = 'here';
      player.isPlaying = true;
      rerender(<Home />);

      expect(screen.getByRole('button', { name: 'Pause Paused song' })).toBeInTheDocument();
    });

    it('moves focus out of the card when resuming on another device', () => {
      player.currentTrack = currentTrack;
      player.localPlaybackDeviceId = 'here';
      player.activeDeviceId = 'elsewhere';
      customRender(<Home />);

      fireEvent.click(screen.getByRole('button', { name: 'Resume Paused song' }));

      expect(togglePlay).toHaveBeenCalled();
      expect(screen.getByRole('heading', { name: /Good .*, Test/ })).toHaveFocus();
    });

    it('waits for the server state, so it never offers to pause another device', () => {
      // Reload: the track is restored from storage, playback state is not.
      player.currentTrack = currentTrack;
      player.playbackVersion = 0;
      const { rerender } = customRender(<Home />);
      expect(screen.queryByText('Continue listening')).not.toBeInTheDocument();

      player.playbackVersion = 7;
      player.isPlaying = true;
      rerender(<Home />);

      expect(screen.queryByText('Continue listening')).not.toBeInTheDocument();
    });

    it('appears once the server reports the restored track as paused', () => {
      player.currentTrack = currentTrack;
      player.playbackVersion = 0;
      const { rerender } = customRender(<Home />);

      player.playbackVersion = 7;
      rerender(<Home />);

      expect(screen.getByRole('button', { name: 'Resume Paused song' })).toBeInTheDocument();
    });

    it('does not appear when playback starts from Home', () => {
      const { rerender } = customRender(<Home />);

      player.currentTrack = currentTrack;
      player.isPlaying = true;
      rerender(<Home />);
      player.isPlaying = false;
      rerender(<Home />);

      expect(screen.queryByText('Continue listening')).not.toBeInTheDocument();
    });
  });
});
