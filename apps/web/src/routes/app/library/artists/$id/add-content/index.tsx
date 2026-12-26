import { LibraryAlbumFromFilesForm } from '@/components/library/albums/create/LibraryAlbumFromFilesForm';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useLibraryStore } from '@/stores/library.store';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/app/library/artists/$id/add-content/')({
  component: RouteComponent,
});

/** Exported for tests — same UI as the route with a known artist id. */
export function ArtistAddContentCreateAlbumView({ artistId }: { artistId: string }) {
  const libraryId = useLibraryStore((state) => state.libraryId);
  const cancelTo = `/app/library/artists/${artistId}`;

  return (
    <div className="-mx-4 flex max-lg:h-full min-h-0 w-[calc(100%+2rem)] min-w-0 flex-col gap-6 overflow-y-auto px-4 pb-6 md:pb-8 lg:h-[calc(100dvh-15rem)] lg:max-h-[calc(100dvh-15rem)] lg:min-h-[calc(100dvh-15rem)] lg:px-6 xl:px-8">
      <div className="mx-auto flex min-h-0 w-full min-w-0 max-w-[1920px] flex-col gap-6 overflow-visible lg:flex-1 lg:min-h-0">
        {!libraryId && (
          <Alert variant="destructive">
            <WarningCircleIcon size={20} />
            <AlertTitle>Library unavailable</AlertTitle>
            <AlertDescription>
              Your library is not ready yet. Please try again later.
            </AlertDescription>
          </Alert>
        )}

        <LibraryAlbumFromFilesForm cancelTo={cancelTo} initialArtistId={artistId} />
      </div>
    </div>
  );
}

function RouteComponent() {
  const { id } = Route.useParams();
  return <ArtistAddContentCreateAlbumView artistId={id} />;
}
