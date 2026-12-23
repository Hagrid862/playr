import { MediaCard } from '@/components/library/MediaCard';
import { Spinner } from '@/components/ui/spinner';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryStore } from '@/stores/library.store';
import { UserIcon } from '@phosphor-icons/react';
import { createFileRoute } from '@tanstack/react-router';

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
      return (
        <div className="flex h-[400px] flex-col items-center justify-center gap-4">
          <Spinner className="size-8 text-primary" />
          <p className="text-muted-foreground animate-pulse">Fetching your artists...</p>
        </div>
      );
    }

    if (artists.length === 0) {
      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center rounded-2xl p-12 text-center backdrop-blur-sm">
          <div className="mb-6 rounded-full bg-stone-800/50 p-6 ring-1 ring-white/5">
            <UserIcon className="size-12 text-muted-foreground" weight="duotone" />
          </div>
          <h3 className="mb-2 text-xl font-semibold text-white">No artists found</h3>
          <p className="mb-8 max-w-sm text-muted-foreground leading-relaxed">
            Your private library is empty. Add your first artist to start building your personal
            collection.
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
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
            placeholderIcon={<UserIcon className="size-1/2 text-stone-400" weight="duotone" />}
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
