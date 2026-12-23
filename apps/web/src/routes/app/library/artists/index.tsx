import { EmptyState } from '@/components/app/EmptyState';
import { MediaCard } from '@/components/library/MediaCard';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryStore } from '@/stores/library.store';
import { UserIcon } from '@phosphor-icons/react';
import { createFileRoute } from '@tanstack/react-router';
import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';

export const Route = createFileRoute('/app/library/artists/')({
  component: RouteComponent,
  staticData: {
    title: 'Artists',
    description: 'Library',
  },
});

function RouteComponent() {
  const { isLoading: isInitialLoading } = useLibraryArtists();
  const artists = useLibraryStore((state) => state.privateArtists);

  const renderContent = () => {
    if (isInitialLoading) {
      return <CardGridSkeleton label="Fetching your artists..." shape="circle" />;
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
            subtitleAlign="left"
            placeholderIcon={
              <UserIcon className="size-1/2 text-muted-foreground" weight="duotone" />
            }
          />
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col">
      <div className="p-4 flex flex-col gap-4">
        <div className="flex flex-col gap-8">{renderContent()}</div>
      </div>
    </div>
  );
}
