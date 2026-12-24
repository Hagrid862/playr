import { LibraryStorageUsageBar } from '@/components/app/LibraryStorageUsageBar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { pluralize } from '@/lib/display-format';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { PlusIcon, type Icon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';

/** The same request as Home, so both read one cached answer. */
const NEWEST_FIRST = { sortBy: 'addedAt', sortOrder: 'desc' } as const;

function StatTile({
  to,
  icon: IconComponent,
  noun,
  count,
  isError,
}: {
  to: '/app/library/songs' | '/app/library/albums' | '/app/library/artists' | '/app/playlists';
  icon: Icon;
  noun: string;
  count: number | undefined;
  isError: boolean;
}) {
  // "1 song" is split, so the number can be big and the noun still agree with it.
  const label = pluralize(count ?? 0, noun).replace(/^\d+ /, '');

  return (
    <li>
      <Link
        to={to}
        aria-label={count === undefined ? undefined : pluralize(count, noun)}
        className="flex h-full min-h-24 flex-col gap-2 rounded-xl border border-border/50 bg-muted/30 p-4 outline-none transition-colors hover:bg-muted/50 active:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconComponent className="size-5 text-muted-foreground" weight="duotone" aria-hidden />
        {count === undefined && !isError ? (
          <Skeleton className="h-8 w-12" />
        ) : (
          <span className="text-2xl font-bold tabular-nums text-foreground">{count ?? '—'}</span>
        )}
        <span className="text-sm capitalize text-muted-foreground">{label}</span>
      </Link>
    </li>
  );
}

/** What the library holds, how much room it takes and how to add to it. */
export function LibraryOverviewStats() {
  const songs = useLibraryTracks({ limit: 12, ...NEWEST_FIRST });
  const albums = useLibraryAlbums({ limit: 12, ...NEWEST_FIRST });
  const artists = useLibraryArtists(1, 12, NEWEST_FIRST);
  const playlists = useLibraryPlaylists();

  return (
    <div className="flex flex-col gap-6">
      <ul data-testid="library-overview-stats" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          to="/app/library/songs"
          icon={ENTITY_ICONS.track}
          noun="song"
          count={songs.data?.data?.total}
          isError={songs.isError}
        />
        <StatTile
          to="/app/library/albums"
          icon={ENTITY_ICONS.album}
          noun="album"
          count={albums.data?.data?.total}
          isError={albums.isError}
        />
        <StatTile
          to="/app/library/artists"
          icon={ENTITY_ICONS.artist}
          noun="artist"
          count={artists.data?.data?.total}
          isError={artists.isError}
        />
        <StatTile
          to="/app/playlists"
          icon={ENTITY_ICONS.playlist}
          noun="playlist"
          count={playlists.data?.data?.items.length}
          isError={playlists.isError}
        />
      </ul>

      <LibraryStorageUsageBar className="px-0" />

      <div className="flex flex-wrap gap-2">
        <Button asChild className="pointer-coarse:min-h-11">
          <Link to="/app/library/albums/create">
            <PlusIcon aria-hidden />
            New album
          </Link>
        </Button>
        <Button asChild variant="outline" className="pointer-coarse:min-h-11">
          <Link to="/app/library/artists/create">
            <PlusIcon aria-hidden />
            New artist
          </Link>
        </Button>
      </div>
    </div>
  );
}
