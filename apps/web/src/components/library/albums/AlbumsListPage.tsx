import { CardGridSkeleton, ListSkeleton } from '@/components/app/LoadingSkeletons';
import { EmptyState } from '@/components/app/EmptyState';
import { ArtistFilter, GenreFilter } from '@/components/library/LibraryFilters';
import { LibraryToolbar } from '@/components/library/LibraryToolbar';
import { MediaCard } from '@/components/library/MediaCard';
import { MediaRow } from '@/components/library/MediaRow';
import { AlbumLibraryContextMenu } from '@/components/library/albums/AlbumLibraryContextMenu';
import { SortControl } from '@/components/search/SortControl';
import { ViewToggle } from '@/components/search/ViewToggle';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLibraryAlbumsInfinite } from '@/hooks/api/library-albums/useLibraryAlbumsInfinite';
import { useInfiniteScrollFetch } from '@/hooks/useInfiniteScrollFetch';
import { useLibraryListSearch } from '@/hooks/useLibraryListSearch';
import { LIBRARY_SCROLL_CLEAR_PLAYER_CLASS } from '@/lib/app-player-layout';
import { UNKNOWN_ALBUM_LABEL, UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { releaseYear } from '@/lib/format-time';
import {
  defaultSortOrder,
  validateAlbumsSearch,
  withSort,
  type AlbumsListSearch,
} from '@/lib/library/listSearch';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { cn } from '@/lib/utils';
import { useLibraryViewStore } from '@/stores/library-view.store';
import { type LibraryAlbumListSortBy, type ZodAlbum, AlbumSystemKind } from '@repo/contracts';
import { WarningIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';

const LIST_PAGE_SIZE = 50;
const DEFAULT_SORT: LibraryAlbumListSortBy = 'addedAt';

const SORT_OPTIONS: readonly { value: LibraryAlbumListSortBy; label: string }[] = [
  { value: 'addedAt', label: 'Date added' },
  { value: 'name', label: 'Name' },
  { value: 'artist', label: 'Artist' },
  { value: 'year', label: 'Year' },
];

export function AlbumsListPage({
  search = {},
  onSearchChange = () => {},
}: {
  /** Sort and filters from the URL. */
  search?: AlbumsListSearch;
  onSearchChange?: (next: AlbumsListSearch) => void;
}) {
  const [current, setSearch] = useLibraryListSearch({
    list: 'albums',
    search,
    validate: validateAlbumsSearch,
    onSearchChange,
  });
  const sort = current.sort ?? DEFAULT_SORT;
  const order = current.order ?? defaultSortOrder(sort);
  const view = useLibraryViewStore((state) => state.albumsView);
  const setView = useLibraryViewStore((state) => state.setAlbumsView);
  const albumsQuery = useLibraryAlbumsInfinite({
    limit: LIST_PAGE_SIZE,
    genreId: current.genre,
    artistId: current.artist,
    sortBy: sort,
    sortOrder: order,
  });

  const albums = useMemo<ZodAlbum[]>(() => {
    const pages = albumsQuery.data?.pages;
    if (!pages?.length) return [];
    return pages
      .flatMap((page) => page.data?.items ?? [])
      .map((item) => item.album)
      .filter((album): album is ZodAlbum => !!album);
  }, [albumsQuery.data]);

  const sentinelRef = useInfiniteScrollFetch({
    hasNextPage: albumsQuery.hasNextPage === true,
    isFetchingNextPage: albumsQuery.isFetchingNextPage,
    fetchNextPage: albumsQuery.fetchNextPage,
    // The previous sort's pages say nothing about what is left of the new one.
    enabled: !albumsQuery.isPlaceholderData,
  });

  const isFiltered = Boolean(current.genre || current.artist);
  // An empty previous result says nothing about the list being fetched now.
  const isLoading = albumsQuery.isPending || (albumsQuery.isPlaceholderData && albums.length === 0);
  const isEmpty = !isLoading && !albumsQuery.isError && albums.length === 0;

  const toolbar = (
    <LibraryToolbar
      filters={
        <>
          <GenreFilter
            value={current.genre}
            onChange={(genre) => setSearch({ ...current, genre })}
          />
          <ArtistFilter
            value={current.artist}
            onChange={(artist) => setSearch({ ...current, artist })}
          />
        </>
      }
    >
      <SortControl
        options={SORT_OPTIONS}
        value={sort}
        direction={order}
        onValueChange={(next) =>
          setSearch(withSort(current, next, defaultSortOrder(next), DEFAULT_SORT))
        }
        onDirectionChange={(next) => setSearch(withSort(current, sort, next, DEFAULT_SORT))}
      />
      <ViewToggle value={view} onChange={setView} />
    </LibraryToolbar>
  );

  const renderContent = () => {
    if (isLoading) {
      return view === 'grid' ? (
        <CardGridSkeleton label="Fetching your albums..." />
      ) : (
        <ListSkeleton label="Fetching your albums..." />
      );
    }

    if (albumsQuery.isError && albums.length === 0) {
      return (
        <EmptyState icon={WarningIcon} title="Could not load albums">
          <Button type="button" variant="outline" onClick={() => void albumsQuery.refetch()}>
            Try again
          </Button>
        </EmptyState>
      );
    }

    if (albums.length === 0) {
      return isFiltered ? (
        <EmptyState icon={ENTITY_ICONS.album} title="No albums match these filters">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSearch({ ...current, genre: undefined, artist: undefined })}
          >
            Clear filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState
          icon={ENTITY_ICONS.album}
          title="No albums found"
          description="Your library is empty. Create your first album to get started."
        >
          <Button asChild>
            <Link to="/app/library/albums/create">New album</Link>
          </Button>
        </EmptyState>
      );
    }

    const items = albums.map((album) => {
      const isUnknown = album.systemKind === AlbumSystemKind.unknown_bucket;
      const title = isUnknown ? UNKNOWN_ALBUM_LABEL : album.name;
      const artists = album.artists?.length
        ? album.artists.map((artist) => artist.name).join(', ')
        : UNKNOWN_ARTIST_LABEL;
      const year = releaseYear(album.releaseDate);
      const shared = {
        title,
        coverUrl: album.cover?.url ?? undefined,
        placeholderIcon: (
          <ENTITY_ICONS.album className="size-1/2 text-muted-foreground" weight="duotone" />
        ),
        contextMenu: <AlbumLibraryContextMenu album={album} />,
      };

      return view === 'grid' ? (
        <MediaCard
          key={album.id}
          {...shared}
          id={album.id}
          // Same as on Home: just who made it, plus the year when sorted by it.
          subtitle={sort === 'year' ? `${artists} - ${year ?? 'no year'}` : artists}
          link="/app/library/albums/$id"
        />
      ) : (
        <MediaRow
          key={album.id}
          {...shared}
          subtitle={artists}
          meta={year}
          link={`/app/library/albums/${album.id}`}
        />
      );
    });

    return (
      <>
        <div className={view === 'grid' ? MEDIA_GRID_CLASS : 'flex flex-col'}>{items}</div>
        {albumsQuery.isFetchingNextPage ? (
          <div className="flex justify-center py-4">
            <Spinner className="size-6 text-primary" />
          </div>
        ) : null}
      </>
    );
  };

  return (
    <div className={cn('flex flex-col gap-4', LIBRARY_SCROLL_CLEAR_PLAYER_CLASS)}>
      {isEmpty && !isFiltered ? null : toolbar}
      {renderContent()}
      <div ref={sentinelRef} className="h-1 w-full" aria-hidden />
    </div>
  );
}
