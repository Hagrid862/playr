import { Button } from '@/components/ui/button';
import { useLibraryGenresInfinite } from '@/hooks/api/library-genres/useLibraryGenresInfinite';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CaretRightIcon, MusicNotesIcon } from '@phosphor-icons/react';
import { CardGridSkeleton, ListSkeleton } from '@/components/app/LoadingSkeletons';
import { EmptyState } from '@/components/app/EmptyState';

export const Route = createFileRoute('/app/library/genres/')({
  component: RouteComponent,
});

function RouteComponent() {
  // Same page size as the desktop sidebar, so both read one cached list.
  const { data, isPending, error, isError, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLibraryGenresInfinite({ limit: 50 });
  const genres = data?.pages.flatMap((page) => page.data?.items ?? []) ?? [];

  if (isPending) {
    return (
      <>
        <ListSkeleton label="Fetching your genres..." className="md:hidden" />
        <div className="hidden md:block">
          <CardGridSkeleton label="Fetching your genres..." />
        </div>
      </>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl p-12 text-center backdrop-blur-sm">
        <h3 className="heading-section mb-2 text-destructive">Failed to load genres</h3>
        <p className="text-muted-foreground">{error?.message || 'An unexpected error occurred.'}</p>
      </div>
    );
  }

  if (genres.length === 0) {
    return (
      <EmptyState
        icon={MusicNotesIcon}
        title="No genres found"
        description="Your library is empty. Add your first genre to get started."
      />
    );
  }

  // Desktop lists genres in the layout sidebar; phones get the list here.
  return (
    <>
      <ul className="flex flex-col gap-1 md:hidden">
        {genres.map((genre) => (
          <li key={genre.id}>
            <Link
              to="/app/library/genres/$genreId"
              params={{ genreId: genre.id }}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium hover:bg-surface/40"
            >
              <span className="truncate">{genre.name}</span>
              <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <div className="flex justify-center py-4 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="pointer-coarse:min-h-11"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? 'Loading...' : 'Load more'}
          </Button>
        </div>
      ) : null}
      <EmptyState
        icon={MusicNotesIcon}
        title="Select a genre"
        description="Pick a genre from the list to see its albums and songs."
        className="hidden md:flex"
      />
    </>
  );
}
