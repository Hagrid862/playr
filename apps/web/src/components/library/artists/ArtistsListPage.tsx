import { CardGridSkeleton, ListSkeleton } from '@/components/app/LoadingSkeletons';
import { EmptyState } from '@/components/app/EmptyState';
import { GenreFilter } from '@/components/library/LibraryFilters';
import { LibraryToolbar } from '@/components/library/LibraryToolbar';
import { MediaCard } from '@/components/library/MediaCard';
import { MediaRow } from '@/components/library/MediaRow';
import { SortControl } from '@/components/search/SortControl';
import { ViewToggle } from '@/components/search/ViewToggle';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLibraryArtistsInfinite } from '@/hooks/api/library-artists/useLibraryArtistsInfinite';
import { useInfiniteScrollFetch } from '@/hooks/useInfiniteScrollFetch';
import { useLibraryListSearch } from '@/hooks/useLibraryListSearch';
import { LIBRARY_SCROLL_CLEAR_PLAYER_CLASS } from '@/lib/app-player-layout';
import { artistKindLabel } from '@/lib/display-format';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import {
  defaultSortOrder,
  validateArtistsSearch,
  withSort,
  type ArtistsListSearch,
} from '@/lib/library/listSearch';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { cn } from '@/lib/utils';
import { useLibraryViewStore } from '@/stores/library-view.store';
import type { LibraryArtistListSortBy, ZodArtist } from '@repo/contracts';
import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';

const LIST_PAGE_SIZE = 50;
const DEFAULT_SORT: LibraryArtistListSortBy = 'name';

const SORT_OPTIONS: readonly { value: LibraryArtistListSortBy; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'addedAt', label: 'Date added' },
];

export function ArtistsListPage({
  search = {},
  onSearchChange = () => {},
}: {
  /** Sort and filters from the URL. */
  search?: ArtistsListSearch;
  onSearchChange?: (next: ArtistsListSearch) => void;
}) {
  const [current, setSearch] = useLibraryListSearch({
    list: 'artists',
    search,
    validate: validateArtistsSearch,
    onSearchChange,
  });
  const sort = current.sort ?? DEFAULT_SORT;
  const order = current.order ?? defaultSortOrder(sort);
  const view = useLibraryViewStore((state) => state.artistsView);
  const setView = useLibraryViewStore((state) => state.setArtistsView);
  const artistsQuery = useLibraryArtistsInfinite({
    limit: LIST_PAGE_SIZE,
    genreId: current.genre,
    sortBy: sort,
    sortOrder: order,
  });

  const artists = useMemo<ZodArtist[]>(() => {
    const pages = artistsQuery.data?.pages;
    if (!pages?.length) return [];
    return pages
      .flatMap((page) => page.data?.items ?? [])
      .map((item) => item.artist)
      .filter((artist): artist is ZodArtist => !!artist);
  }, [artistsQuery.data]);

  const sentinelRef = useInfiniteScrollFetch({
    hasNextPage: artistsQuery.hasNextPage === true,
    isFetchingNextPage: artistsQuery.isFetchingNextPage,
    fetchNextPage: artistsQuery.fetchNextPage,
    // The previous sort's pages say nothing about what is left of the new one.
    enabled: !artistsQuery.isPlaceholderData,
  });

  const isFiltered = Boolean(current.genre);
  // An empty previous result says nothing about the list being fetched now.
  const isLoading =
    artistsQuery.isPending || (artistsQuery.isPlaceholderData && artists.length === 0);
  const isEmpty = !isLoading && !artistsQuery.isError && artists.length === 0;

  const toolbar = (
    <LibraryToolbar
      filters={
        <GenreFilter value={current.genre} onChange={(genre) => setSearch({ ...current, genre })} />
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
        <CardGridSkeleton label="Fetching your artists..." shape="circle" />
      ) : (
        <ListSkeleton label="Fetching your artists..." />
      );
    }

    if (artistsQuery.isError && artists.length === 0) {
      const errorMessage =
        artistsQuery.error instanceof Error ? artistsQuery.error.message : 'Could not load artists';
      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 rounded-xl p-12 text-center">
          <h3 className="heading-section text-foreground">Could not load artists</h3>
          <p className="max-w-md text-sm text-destructive">{errorMessage}</p>
          <Button
            type="button"
            variant="outline"
            className="pointer-coarse:min-h-11"
            onClick={() => void artistsQuery.refetch()}
          >
            Try again
          </Button>
        </div>
      );
    }

    if (artists.length === 0) {
      return isFiltered ? (
        <EmptyState icon={ENTITY_ICONS.artist} title="No artists match these filters">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSearch({ ...current, genre: undefined })}
          >
            Clear filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState
          icon={ENTITY_ICONS.artist}
          title="No artists found"
          description="Your library is empty. Create your first artist to get started."
        >
          <Button asChild>
            <Link to="/app/library/artists/create">New artist</Link>
          </Button>
        </EmptyState>
      );
    }

    const items = artists.map((artist) => {
      const shared = {
        title: artist.name,
        subtitle: artistKindLabel(artist),
        coverUrl: artist.avatar?.url ?? undefined,
        coverStyle: 'circle' as const,
        link: `/app/library/artists/${artist.id}`,
        placeholderIcon: (
          <ENTITY_ICONS.artist className="size-1/2 text-muted-foreground" weight="duotone" />
        ),
      };

      return view === 'grid' ? (
        <MediaCard key={artist.id} id={artist.id} {...shared} />
      ) : (
        <MediaRow key={artist.id} {...shared} />
      );
    });

    return (
      <>
        <div className={view === 'grid' ? MEDIA_GRID_CLASS : 'flex flex-col'}>{items}</div>
        {artistsQuery.isFetchingNextPage ? (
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
