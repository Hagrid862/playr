import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { useLibrary } from '@/hooks/api/library/useLibrary';
import { useListenHistorySync } from '@/hooks/api/library/useListenHistorySync';
import {
  RECENTLY_PLAYED_PAGE_LIMIT,
  useRecentlyPlayedTracks,
} from '@/hooks/api/library/useRecentlyPlayedTracks';
import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';
import { HomeContinueListening } from '@/components/app/home/HomeContinueListening';
import { HomeCreateLibrary } from '@/components/app/home/HomeCreateLibrary';
import { HomeFirstImport } from '@/components/app/home/HomeFirstImport';
import { HomeLoadError } from '@/components/app/home/HomeLoadError';
import { HomeSection } from '@/components/app/home/HomeSection';
import { useHomeList } from '@/components/app/home/useHomeList';
import { MediaCard } from '@/components/library/MediaCard';
import { DiscIcon, UsersThreeIcon, PlaylistIcon, MusicNotesIcon } from '@phosphor-icons/react';
import { useAuthStore } from '@/stores/auth.store';
import { PlaylistSystemRole, type ZodTrackListItem } from '@repo/contracts';
import { FavoritesPlaylistCover } from '@/components/playlists/FavoritesPlaylistCover';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { Link, useNavigate } from '@tanstack/react-router';
import { cn } from '@/lib/utils';
import { ApiError } from '@/lib/api-error';
import { useRef, useState } from 'react';

/** The server sorts before it cuts to 12, so a new addition is always on Home. */
const NEWEST_FIRST = { sortBy: 'addedAt', sortOrder: 'desc' } as const;

export function Home() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Where focus goes when a retry removes the button that was pressed.
  const focusHeading = () => headingRef.current?.focus();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="flex flex-col gap-8 pb-8">
      <header className="px-4 py-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="heading-page rounded-md text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {getGreeting()}, {user?.firstName ?? 'Guest'}
        </h1>
      </header>

      {/* Guests only see the greeting behind GuestOverlay; nothing is requested for them. */}
      {isAuthenticated && <HomeContent focusHeading={focusHeading} />}
    </div>
  );
}

function HomeContent({ focusHeading }: { focusHeading: () => void }) {
  const library = useLibrary();
  // Refetching a query that has no data (window focus, reconnect) clears its error and makes it
  // pending again. The last settled error keeps the same screen, focus and messages meanwhile.
  const [settledError, setSettledError] = useState<Error | null>(null);
  if (!library.isPending && library.error !== settledError) setSettledError(library.error);
  const error = library.isPending ? settledError : library.error;

  // Lists answer 412 without a library, so they are only requested once it is not known missing.
  const renderLibrary = () => {
    if (library.isPending && !error) {
      // Paused means offline: nothing will arrive until the connection is back.
      if (library.isPaused) {
        return (
          <HomeLoadError
            onRetry={() => {
              focusHeading();
              void library.refetch();
            }}
          />
        );
      }
      return <CardGridSkeleton label="Loading your library…" count={6} />;
    }
    if (!library.data && error instanceof ApiError && error.status === 404) {
      return <HomeCreateLibrary onCreate={focusHeading} />;
    }
    return (
      <HomeLibrary
        focusHeading={focusHeading}
        onRetryLibrary={() => {
          if (error) void library.refetch();
        }}
      />
    );
  };

  return (
    <>
      <HomeContinueListening onLeave={focusHeading} />
      {renderLibrary()}
    </>
  );
}

/** Section order: playlists, recently played, albums, recently added songs, artists. */
function HomeLibrary({
  onRetryLibrary,
  focusHeading,
}: {
  onRetryLibrary: () => void;
  focusHeading: () => void;
}) {
  const navigate = useNavigate();
  const albumsQuery = useLibraryAlbums({ limit: 12, ...NEWEST_FIRST });
  const artistsQuery = useLibraryArtists(1, 12, NEWEST_FIRST);
  const playlistsQuery = useLibraryPlaylists();
  const tracksQuery = useLibraryTracks({ limit: 12, ...NEWEST_FIRST });
  const hasUser = useAuthStore((state) => Boolean(state.user));
  const {
    tracks: recentlyPlayed,
    isLoading: historyLoading,
    refetch: refetchHistory,
  } = useRecentlyPlayedTracks({ enabled: hasUser });
  const { data: albumsData } = albumsQuery;
  const { data: artistsData } = artistsQuery;
  const { data: playlistsData } = playlistsQuery;
  const { data: tracksData } = tracksQuery;

  const playTrack = usePlayerStore((state) => state.playTrack);
  const playZodTrack = (track: ZodTrackListItem) => playTrack(zodTrackToPlaybackTrack(track));

  const playlistList = useHomeList(playlistsQuery);
  const albumList = useHomeList(albumsQuery);
  const trackList = useHomeList(tracksQuery);
  const artistList = useHomeList(artistsQuery);
  const lists = [playlistList, albumList, trackList, artistList];

  if (lists.every((list) => list.hasFailed)) {
    return (
      <HomeLoadError
        onRetry={() => {
          focusHeading();
          onRetryLibrary();
          lists.forEach((list) => list.retry());
          // Its section hides itself on failure, so this is the only way to ask for it again.
          if (hasUser) void refetchHistory();
        }}
      />
    );
  }

  const allPlaylists = playlistsData?.data?.items ?? [];
  const hasPins = allPlaylists.some((playlist) => playlist.pinned);
  // Favorites always comes first, so it counts as pinned even without a sidebar pin.
  const playlists = allPlaylists
    .filter(
      (playlist) =>
        !hasPins || playlist.pinned || playlist.systemRole === PlaylistSystemRole.favorites,
    )
    .slice(0, 12);
  const artists = artistsData?.data?.items?.slice(0, 12) ?? [];
  const albums = albumsData?.data?.items?.slice(0, 12) ?? [];
  const tracks = tracksData?.data?.items?.slice(0, 12) ?? [];

  const hasNoSongs = !!tracksData && tracks.length === 0;
  // Right after an import the cache still says "no songs"; wait for the first refetch.
  const showFirstImport =
    hasNoSongs && (tracksQuery.isFetchedAfterMount || !tracksQuery.isFetching);
  // A new account only has an empty Favorites playlist, which would compete with the import step.
  const onlyEmptyFavorites = allPlaylists.every(
    (playlist) =>
      playlist.systemRole === PlaylistSystemRole.favorites &&
      !playlist.pinned &&
      playlist.trackCount === 0,
  );

  return (
    <>
      <RecentlyPlayedRefresh enabled={hasUser} />
      {showFirstImport && <HomeFirstImport />}
      {/* Otherwise only the greeting would show until a slow refetch answers. */}
      {hasNoSongs && !showFirstImport && (
        <CardGridSkeleton label="Loading your library…" count={6} />
      )}

      <HomeSection
        title={hasPins ? 'Pinned Playlists' : 'Your Playlists'}
        noun="playlists"
        viewAllTo="/app/playlists"
        isLoading={playlistList.isLoading}
        isError={playlistList.hasFailed}
        isEmpty={playlists.length === 0 || (hasNoSongs && onlyEmptyFavorites)}
        onRetry={playlistList.retry}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {playlists.map((playlist, i) => {
            const isFavorites = playlist.systemRole === PlaylistSystemRole.favorites;
            return (
              <div
                key={playlist.id}
                className={cn(i >= 4 && 'hidden sm:block', i >= 9 && 'sm:hidden md:block')}
              >
                <MediaCard
                  id={playlist.id}
                  title={playlist.name}
                  subtitle="Playlist"
                  coverUrl={playlist.cover?.url ?? undefined}
                  link="/app/playlists/$playlistId"
                  routeParams={{ playlistId: playlist.id }}
                  coverSlot={isFavorites ? <FavoritesPlaylistCover /> : undefined}
                  placeholderIcon={
                    <PlaylistIcon className="size-1/2 text-muted-foreground" weight="duotone" />
                  }
                />
              </div>
            );
          })}
        </div>
      </HomeSection>

      {/* A failed history request only hides this section; there is no full list to link to. */}
      <HomeSection
        title="Recently Played"
        noun="recently played songs"
        isLoading={historyLoading}
        isEmpty={recentlyPlayed.length === 0}
      >
        <TrackGrid tracks={recentlyPlayed} onPlay={playZodTrack} />
      </HomeSection>

      <HomeSection
        title="Your Albums"
        noun="albums"
        viewAllTo="/app/library/albums"
        isLoading={albumList.isLoading}
        isError={albumList.hasFailed}
        isEmpty={albums.length === 0}
        onRetry={albumList.retry}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {albums.map((item, i) => {
            const artists = item.album?.artists ?? [];
            return (
              <div
                key={item.albumId}
                className={cn(i >= 4 && 'hidden sm:block', i >= 9 && 'sm:hidden md:block')}
              >
                <MediaCard
                  id={item.albumId}
                  as="div"
                  title={item.album?.name ?? 'Unknown Album'}
                  coverUrl={item.album?.cover?.url ?? undefined}
                  link="/app/library/albums/$id"
                  onClick={() =>
                    navigate({ to: '/app/library/albums/$id', params: { id: item.albumId } })
                  }
                  placeholderIcon={
                    <DiscIcon className="size-1/2 text-muted-foreground" weight="duotone" />
                  }
                  subtitle={
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {artists.map((a, idx) => (
                        <span key={a.id} className="flex items-center">
                          <Link
                            to="/app/library/artists/$id"
                            params={{ id: a.id }}
                            className="hover:text-foreground/90 relative z-10"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {a.name}
                          </Link>
                          {idx < artists.length - 1 && <span className="mr-1">,</span>}
                        </span>
                      ))}
                    </div>
                  }
                />
              </div>
            );
          })}
        </div>
      </HomeSection>

      <HomeSection
        title="Recently Added Songs"
        noun="songs"
        viewAllTo="/app/library/songs"
        isLoading={trackList.isLoading}
        isError={trackList.hasFailed}
        isEmpty={tracks.length === 0}
        onRetry={trackList.retry}
      >
        <TrackGrid tracks={tracks} onPlay={playZodTrack} />
      </HomeSection>

      <HomeSection
        title="Your Artists"
        noun="artists"
        viewAllTo="/app/library/artists"
        isLoading={artistList.isLoading}
        isError={artistList.hasFailed}
        isEmpty={artists.length === 0}
        onRetry={artistList.retry}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {artists.map((item, i) => (
            <div
              key={item.artistId}
              className={cn(i >= 4 && 'hidden sm:block', i >= 9 && 'sm:hidden md:block')}
            >
              <MediaCard
                id={item.artistId}
                title={item.artist?.name ?? 'Unknown Artist'}
                subtitle="Artist"
                coverUrl={item.artist?.avatar?.url ?? undefined}
                link="/app/library/artists/$id"
                coverStyle="circle"
                placeholderIcon={
                  <UsersThreeIcon className="size-1/2 text-muted-foreground" weight="duotone" />
                }
              />
            </div>
          ))}
        </div>
      </HomeSection>
    </>
  );
}

/**
 * Keeps the Recently Played query fresh after plays/skips. Lives in its own component because
 * useListenHistorySync subscribes to the whole player store; this keeps those re-renders off Home.
 */
function RecentlyPlayedRefresh({ enabled }: { enabled: boolean }) {
  useListenHistorySync({ enabled, limit: RECENTLY_PLAYED_PAGE_LIMIT });
  return null;
}

function TrackGrid({
  tracks,
  onPlay,
}: {
  tracks: ZodTrackListItem[];
  onPlay: (track: ZodTrackListItem) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
      {tracks.map((track, i) => {
        const artists = track.artists ?? [];
        const album = track.album;
        return (
          <div
            key={track.id}
            className={cn(i >= 4 && 'hidden sm:block', i >= 9 && 'sm:hidden md:block')}
          >
            <MediaCard
              id={track.id}
              as="div"
              title={track.title ?? 'Unknown Song'}
              coverUrl={album?.cover?.url ?? undefined}
              link="/app/library/albums/$id"
              routeParams={{ id: track.albumId ?? '' }}
              onClick={() => onPlay(track)}
              placeholderIcon={
                <MusicNotesIcon className="size-1/2 text-muted-foreground" weight="duotone" />
              }
              subtitle={
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {artists.map((a, idx) => (
                    <span key={a.id} className="flex items-center">
                      <Link
                        to="/app/library/artists/$id"
                        params={{ id: a.id }}
                        className="hover:text-foreground/90 relative z-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {a.name}
                      </Link>
                      {idx < artists.length - 1 && <span className="mr-1">,</span>}
                    </span>
                  ))}
                  {album && (
                    <>
                      <span className="h-1 w-1 rounded-full bg-foreground/20 shrink-0" />
                      <Link
                        to="/app/library/albums/$id"
                        params={{ id: album.id }}
                        className="hover:text-foreground/90 relative z-10 truncate"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {album.name}
                      </Link>
                    </>
                  )}
                </div>
              }
            />
          </div>
        );
      })}
    </div>
  );
}
