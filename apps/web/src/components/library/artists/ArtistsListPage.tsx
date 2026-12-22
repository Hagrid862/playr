import { MediaCard } from '@/components/library/MediaCard';
import { EmptyState } from '@/components/app/EmptyState';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLibraryArtistsInfinite } from '@/hooks/api/library-artists/useLibraryArtistsInfinite';
import { useInfiniteScrollFetch } from '@/hooks/useInfiniteScrollFetch';
import { LIBRARY_SCROLL_CLEAR_PLAYER_CLASS } from '@/lib/app-player-layout';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { cn } from '@/lib/utils';
import type { ZodArtist } from '@repo/contracts';
import { UserIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';

const LIST_PAGE_SIZE = 50;

export function ArtistsListPage() {
  const artistsQuery = useLibraryArtistsInfinite({ limit: LIST_PAGE_SIZE });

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
  });

  if (artistsQuery.isPending) {
    return <CardGridSkeleton label="Fetching your artists..." shape="circle" />;
  }

  if (artistsQuery.isError) {
    const errorMessage =
      artistsQuery.error instanceof Error ? artistsQuery.error.message : 'Could not load artists';
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 rounded-xl p-12 text-center">
        <h3 className="heading-section text-foreground">Could not load artists</h3>
        <p className="max-w-md text-sm text-destructive">{errorMessage}</p>
        <Button type="button" variant="outline" onClick={() => void artistsQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (artists.length === 0) {
    return (
      <EmptyState
        icon={UserIcon}
        title="No artists found"
        description="Your library is empty. Add your first artist to get started."
      />
    );
  }

  return (
    <div className={cn('flex flex-col gap-8', LIBRARY_SCROLL_CLEAR_PLAYER_CLASS)}>
      <div className={MEDIA_GRID_CLASS}>
        {artists.map((artist) => (
          <MediaCard
            key={artist.id}
            id={artist.id}
            title={artist.name}
            subtitle={artist.isCommunity ? 'Community Artist' : 'Private Artist'}
            coverUrl={artist.avatar?.url ?? undefined}
            link={`/app/library/artists/${artist.id}`}
            coverStyle="circle"
            placeholderIcon={
              <UserIcon className="size-1/2 text-muted-foreground" weight="duotone" />
            }
          />
        ))}
      </div>
      {artistsQuery.isFetchingNextPage ? (
        <div className="flex justify-center py-4">
          <Spinner className="size-6 text-primary" />
        </div>
      ) : null}
      <div ref={sentinelRef} className="h-1 w-full" aria-hidden />
    </div>
  );
}
