import { PlaylistLibraryCard } from '@/components/playlists/PlaylistLibraryCard';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { PlaylistIcon, WarningIcon } from '@phosphor-icons/react';
import { createFileRoute } from '@tanstack/react-router';
import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';
import { EmptyState } from '@/components/app/EmptyState';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/app/playlists/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { data, isLoading, isError, refetch } = useLibraryPlaylists();
  const items = data?.data?.items ?? [];

  if (isLoading) {
    return (
      <div className="flex flex-col gap-8">
        <CardGridSkeleton label="Loading playlists…" />
      </div>
    );
  }

  // A failed refresh keeps the list that is already there.
  if (isError && !data) {
    return (
      <EmptyState icon={WarningIcon} title="Could not load playlists">
        <Button type="button" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </EmptyState>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={PlaylistIcon}
        title="No playlists yet"
        description="Create a playlist from the button above, or favorite songs from the player."
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className={MEDIA_GRID_CLASS}>
        {items.map((p) => (
          <PlaylistLibraryCard key={p.id} playlist={p} />
        ))}
      </div>
    </div>
  );
}
