import { MediaCard } from '@/components/library/MediaCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { useLibraryArtistAlbumsInfinite } from '@/hooks/api/library-artists/useLibraryArtistAlbumsInfinite';
import { releaseYear } from '@/lib/format-time';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import type { Icon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

type ReleasesQuery = ReturnType<typeof useLibraryArtistAlbumsInfinite>;

/** One kind of an artist's releases, newest first. Hidden when empty unless `empty` is given. */
export function ArtistReleases({
  title,
  query,
  icon: IconComponent,
  empty,
}: {
  title: string;
  query: ReleasesQuery;
  /** Stands in for a missing cover. */
  icon: Icon;
  empty?: ReactNode;
}) {
  const albums =
    query.data?.pages
      .flatMap((page) => page.data?.items ?? [])
      .flatMap((item) => (item.album ? [item.album] : [])) ?? [];

  if (!query.isPending && !query.isError && albums.length === 0 && !empty) return null;

  const renderContent = () => {
    if (query.isPending) {
      return (
        <div className={MEDIA_GRID_CLASS}>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="aspect-square w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      );
    }

    if (query.isError && albums.length === 0) {
      return <p className="text-sm text-destructive">Could not load {title.toLowerCase()}.</p>;
    }

    if (albums.length === 0) return empty;

    return (
      <div className={MEDIA_GRID_CLASS}>
        {albums.map((album) => (
          <MediaCard
            key={album.id}
            id={album.id}
            title={album.name}
            subtitle={releaseYear(album.releaseDate) ?? ''}
            coverUrl={album.cover?.url ?? undefined}
            link={`/app/library/albums/${album.id}`}
            placeholderIcon={
              <IconComponent className="size-1/2 text-muted-foreground" weight="duotone" />
            }
          />
        ))}
      </div>
    );
  };

  return (
    <section className="flex flex-col gap-6">
      <h3 className="heading-section text-foreground">{title}</h3>
      {renderContent()}
      {query.hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-center pointer-coarse:min-h-11 pointer-coarse:px-4"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Loading...' : 'Load more'}
        </Button>
      ) : null}
    </section>
  );
}
