import { MediaCard } from '@/components/library/MediaCard';
import { AlbumLibraryContextMenu } from '@/components/library/albums/AlbumLibraryContextMenu';
import { EmptyState } from '@/components/app/EmptyState';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLibraryAlbumsInfinite } from '@/hooks/api/library-albums/useLibraryAlbumsInfinite';
import { useInfiniteScrollFetch } from '@/hooks/useInfiniteScrollFetch';
import { LIBRARY_SCROLL_CLEAR_PLAYER_CLASS } from '@/lib/app-player-layout';
import { UNKNOWN_ALBUM_LABEL, UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { cn } from '@/lib/utils';
import { type ZodAlbum, AlbumSystemKind } from '@repo/contracts';
import { DiscIcon, WarningIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';

const LIST_PAGE_SIZE = 50;

export function AlbumsListPage() {
  const albumsQuery = useLibraryAlbumsInfinite({ limit: LIST_PAGE_SIZE });

  const albums = useMemo<ZodAlbum[]>(() => {
    const pages = albumsQuery.data?.pages;
    if (!pages?.length) return [];
    return pages
      .flatMap((page) => page.data?.items ?? [])
      .map((item) => item.album)
      .filter((album): album is ZodAlbum => !!album);
  }, [albumsQuery.data]);

  const sortedAlbums = useMemo(
    () =>
      [...albums].sort(
        (a, b) =>
          (a.systemKind === AlbumSystemKind.unknown_bucket ? 1 : 0) -
          (b.systemKind === AlbumSystemKind.unknown_bucket ? 1 : 0),
      ),
    [albums],
  );

  const sentinelRef = useInfiniteScrollFetch({
    hasNextPage: albumsQuery.hasNextPage === true,
    isFetchingNextPage: albumsQuery.isFetchingNextPage,
    fetchNextPage: albumsQuery.fetchNextPage,
  });

  if (albumsQuery.isPending) {
    return <CardGridSkeleton label="Fetching your albums..." />;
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
    return (
      <EmptyState
        icon={DiscIcon}
        title="No albums found"
        description="Your library is empty. Add your first album to get started."
      />
    );
  }

  return (
    <div className={cn('flex flex-col gap-8', LIBRARY_SCROLL_CLEAR_PLAYER_CLASS)}>
      <div className={MEDIA_GRID_CLASS}>
        {sortedAlbums.map((album) => (
          <MediaCard
            key={album.id}
            id={album.id}
            title={
              album.systemKind === AlbumSystemKind.unknown_bucket ? UNKNOWN_ALBUM_LABEL : album.name
            }
            subtitle={
              (album.artists?.length
                ? album.artists.map((artist) => artist.name).join(', ')
                : UNKNOWN_ARTIST_LABEL) + ` - ${album.type}`
            }
            coverUrl={album.cover?.url ?? undefined}
            link="/app/library/albums/$id"
            placeholderIcon={
              <DiscIcon className="size-1/2 text-muted-foreground" weight="duotone" />
            }
            contextMenu={<AlbumLibraryContextMenu album={album} />}
          />
        ))}
      </div>
      {albumsQuery.isFetchingNextPage ? (
        <div className="flex justify-center py-4">
          <Spinner className="size-6 text-primary" />
        </div>
      ) : null}
      <div ref={sentinelRef} className="h-1 w-full" aria-hidden />
    </div>
  );
}
