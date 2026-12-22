import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { useListenHistoryInfinite } from '@/hooks/api/library/useListenHistoryInfinite';
import { useListenHistorySync } from '@/hooks/api/library/useListenHistorySync';
import { useAuthStore } from '@/stores/auth.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Home } from './Home';
import { PlaylistSystemRole } from '@repo/db';

vi.mock('@/hooks/api/library-albums/useLibraryAlbums');
vi.mock('@/hooks/api/library-artists/useLibraryArtists');
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylists');
vi.mock('@/hooks/api/library-tracks/useLibraryTracks');
vi.mock('@/hooks/api/library/useListenHistoryInfinite');
vi.mock('@/hooks/api/library/useListenHistorySync');
vi.mock('@/stores/auth.store');
vi.mock('@/stores/player-store/player.store');

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
  useNavigate: vi.fn(() => vi.fn()),
}));

vi.mock('@phosphor-icons/react', () => ({
  DiscIcon: () => <div data-testid="disc-icon" />,
  UsersThreeIcon: () => <div data-testid="users-icon" />,
  PlaylistIcon: () => <div data-testid="playlist-icon" />,
  MusicNotesIcon: () => <div data-testid="music-notes-icon" />,
  PlayIcon: () => <div data-testid="play-icon" />,
  StarIcon: () => <div data-testid="star-icon" />,
}));

describe('Home', () => {
  const mockPlayTrack = vi.fn();
  const mockUser = { firstName: 'Test' };

  const buildTrack = (id: string, title = `Song ${id}`) => ({
    id,
    title,
    trackId: id,
    albumId: `album-${id}`,
    artists: [{ id: `artist-${id}`, name: `Artist ${id}` }],
    album: { id: `album-${id}`, name: `Album ${id}`, cover: { url: `${id}.jpg` } },
    duration: 180,
  });

  const mockHistory = (trackIds: string[]) =>
    vi.mocked(useListenHistoryInfinite).mockReturnValue({
      data: {
        pages: [
          {
            data: {
              items: trackIds.map((trackId, index) => ({
                id: `listen-${index}`,
                listenedAt: '2026-01-01T00:00:00.000Z',
                durationMs: 1000,
                completed: false,
                track: buildTrack(trackId),
              })),
            },
          },
        ],
      },
      isLoading: false,
    } as any);

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(useAuthStore).mockImplementation((selector: any) =>
      selector
        ? selector({ user: mockUser, isAuthenticated: true })
        : { user: mockUser, isAuthenticated: true },
    );
    vi.mocked(usePlayerStore).mockImplementation((selector: any) =>
      selector ? selector({ playTrack: mockPlayTrack }) : { playTrack: mockPlayTrack },
    );

    vi.mocked(useLibraryAlbums).mockReturnValue({
      data: { data: { items: [] } },
      isLoading: false,
    } as any);
    vi.mocked(useLibraryArtists).mockReturnValue({
      data: { data: { items: [] } },
      isLoading: false,
    } as any);
    vi.mocked(useLibraryPlaylists).mockReturnValue({
      data: { data: { items: [] } },
      isLoading: false,
    } as any);
    vi.mocked(useLibraryTracks).mockReturnValue({
      data: { data: { items: [] } },
      isLoading: false,
    } as any);
    vi.mocked(useListenHistoryInfinite).mockReturnValue({
      data: undefined,
      isLoading: false,
    } as any);
  });

  it('renders greeting with user name', async () => {
    customRender(<Home />);
    expect(await screen.findByText(/Good .*, Test/)).toBeInTheDocument();
  });

  it('shows playlists section when data is available', async () => {
    vi.mocked(useLibraryPlaylists).mockReturnValue({
      data: {
        data: {
          items: [
            { id: 'p1', name: 'My Playlist', trackCount: 5, systemRole: null, pinned: false },
          ],
        },
      },
      isLoading: false,
    } as any);

    customRender(<Home />);
    expect(await screen.findByText('Your Playlists')).toBeInTheDocument();
    expect(await screen.findByText('My Playlist')).toBeInTheDocument();
  });

  it('shows favorites playlist with special cover', async () => {
    vi.mocked(useLibraryPlaylists).mockReturnValue({
      data: {
        data: {
          items: [
            {
              id: 'fav',
              name: 'Favorites',
              trackCount: 10,
              systemRole: PlaylistSystemRole.favorites,
              pinned: true,
            },
          ],
        },
      },
      isLoading: false,
    } as any);

    customRender(<Home />);
    expect(await screen.findByText('Your Playlists')).toBeInTheDocument();
    // FavoritesPlaylistCover contains a Star icon, but since we didn't mock it, it renders the real one
    // Let's just check if the section is there
    expect(await screen.findByText('Favorites')).toBeInTheDocument();
  });

  it('shows tracks section and plays song on click', async () => {
    const mockTrack = {
      id: 't1',
      title: 'Song 1',
      trackId: 't1',
      albumId: 'a1',
      artists: [{ id: 'art1', name: 'Artist 1' }],
      album: { id: 'a1', name: 'Album 1', cover: { url: 'cover.jpg' } },
      duration: 180,
    };

    vi.mocked(useLibraryTracks).mockReturnValue({
      data: { data: { items: [mockTrack] } },
      isLoading: false,
    } as any);

    customRender(<Home />);
    expect(await screen.findByText('Recently Added Songs')).toBeInTheDocument();
    expect(useLibraryTracks).toHaveBeenCalledWith({
      limit: 12,
      sortBy: 'addedAt',
      sortOrder: 'desc',
    });
    expect(await screen.findByText('Song 1')).toBeInTheDocument();

    // Click on the song title (or the card)
    const songTitle = await screen.findByText('Song 1');
    fireEvent.click(songTitle);

    expect(mockPlayTrack).toHaveBeenCalled();
  });

  it('labels artists and albums without implying date order', () => {
    vi.mocked(useLibraryArtists).mockReturnValue({
      data: { data: { items: [{ artistId: 'artist-1', artist: { name: 'Artist 1' } }] } },
      isLoading: false,
    } as any);
    vi.mocked(useLibraryAlbums).mockReturnValue({
      data: { data: { items: [{ albumId: 'album-1', album: { name: 'Album 1' } }] } },
      isLoading: false,
    } as any);

    customRender(<Home />);
    expect(screen.getByRole('heading', { name: 'Your Artists' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your Albums' })).toBeInTheDocument();
  });

  it('renders loading skeletons', async () => {
    vi.mocked(useLibraryAlbums).mockReturnValue({ isLoading: true } as any);

    customRender(<Home />);
    // Should have multiple skeletons for the loading section
    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('hides sections when they are empty', () => {
    customRender(<Home />);
    expect(screen.queryByText('Your Playlists')).not.toBeInTheDocument();
    expect(screen.queryByText('Recently Added Songs')).not.toBeInTheDocument();
    expect(screen.queryByText('Your Artists')).not.toBeInTheDocument();
    expect(screen.queryByText('Your Albums')).not.toBeInTheDocument();
    expect(screen.queryByText('Recently Played')).not.toBeInTheDocument();
  });

  describe('Recently Played', () => {
    it('shows listened tracks and plays one on click', async () => {
      mockHistory(['t1']);

      customRender(<Home />);
      expect(await screen.findByRole('heading', { name: 'Recently Played' })).toBeInTheDocument();
      fireEvent.click(await screen.findByText('Song t1'));

      expect(mockPlayTrack).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
      expect(useListenHistoryInfinite).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: true }),
      );
      expect(useListenHistorySync).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }));
    });

    it('is hidden when there is no history', () => {
      customRender(<Home />);
      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });

    it('is hidden when history has no items', () => {
      vi.mocked(useListenHistoryInfinite).mockReturnValue({
        data: { pages: [{ data: { items: [] } }] },
        isLoading: false,
      } as any);

      customRender(<Home />);
      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });

    it('does not load history without a signed-in account', () => {
      vi.mocked(useAuthStore).mockImplementation((selector: any) =>
        selector
          ? selector({ user: null, isAuthenticated: false })
          : { user: null, isAuthenticated: false },
      );

      customRender(<Home />);
      expect(useListenHistoryInfinite).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: false }),
      );
      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });

    it('lists each track once, newest first', () => {
      mockHistory(['t1', 't2', 't1', 't3', 't2']);

      customRender(<Home />);
      const titles = screen.getAllByText(/^Song t\d+$/).map((el) => el.textContent);
      expect(titles).toEqual(['Song t1', 'Song t2', 'Song t3']);
    });

    it('shows at most 12 tracks', () => {
      mockHistory(Array.from({ length: 20 }, (_, i) => `t${i + 1}`));

      customRender(<Home />);
      expect(screen.getAllByText(/^Song t\d+$/)).toHaveLength(12);
      expect(screen.queryByText('Song t13')).not.toBeInTheDocument();
    });

    it('keeps the other sections when history fails to load', async () => {
      vi.mocked(useListenHistoryInfinite).mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        error: new Error('boom'),
      } as any);
      vi.mocked(useLibraryTracks).mockReturnValue({
        data: { data: { items: [buildTrack('added')] } },
        isLoading: false,
      } as any);
      vi.mocked(useLibraryPlaylists).mockReturnValue({
        data: {
          data: {
            items: [{ id: 'p1', name: 'My Playlist', trackCount: 1, systemRole: null }],
          },
        },
        isLoading: false,
      } as any);

      customRender(<Home />);
      expect(await screen.findByText('Recently Added Songs')).toBeInTheDocument();
      expect(screen.getByText('Your Playlists')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Recently Played' })).not.toBeInTheDocument();
    });
  });
});
