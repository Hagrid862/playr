import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { useDeleteLibraryArtist } from '@/hooks/api/library-artists/useDeleteLibraryArtist';
import {
  DiscIcon,
  ListBulletsIcon,
  MusicNoteIcon,
  MusicNotesIcon,
  PencilIcon,
  PlusIcon,
  ShareIcon,
  TrashIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { AlbumType, type ZodTrackListItem } from '@repo/contracts';
import { useLibraryArtistAlbumsInfinite } from '@/hooks/api/library-artists/useLibraryArtistAlbumsInfinite';
import { useLibraryTracksInfinite } from '@/hooks/api/library-tracks/useLibraryTracksInfinite';
import { useFetchAllPages } from '@/hooks/useFetchAllPages';
import { ArtistReleases } from '@/components/library/artists/ArtistReleases';
import { ArtistSongs } from '@/components/library/artists/ArtistSongs';
import { hasCompleteAudio } from '@/lib/library/audioProcessingSummary';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { shuffleArray } from '@/lib/playback/queue/playback-queue';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { useLibraryArtist } from '@/hooks/api/library-artists/useLibraryArtist';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DetailActions } from '@/components/library/DetailActions';
import { DetailHeader } from '@/components/library/DetailHeader';
import { shareOrCopyAppLink } from '@/lib/share-app-link';
import { artistKindLabel } from '@/lib/display-format';
import { DetailPageSkeleton } from '@/components/app/LoadingSkeletons';
import { ResourceLoadError } from '@/components/app/ResourceLoadError';

export const Route = createFileRoute('/app/library/artists/$id/')({
  component: RouteComponent,
});

/** `1 song`, `3 songs`; nothing while the number is unknown or zero. */
function countLabel(count: number | undefined, noun: string) {
  return count ? `${count} ${noun}${count === 1 ? '' : 's'}` : null;
}

function RouteComponent() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const { data: artistResponse, error: artistError, refetch: refetchArtist } = useLibraryArtist(id);
  const artist = artistResponse?.data?.artist;

  const { mutateAsync: deleteArtist, isPending: isDeleting } = useDeleteLibraryArtist();
  const albumsQuery = useLibraryArtistAlbumsInfinite({
    artistId: id,
    type: AlbumType.album,
    limit: 50,
  });
  const epsQuery = useLibraryArtistAlbumsInfinite({ artistId: id, type: AlbumType.ep, limit: 50 });
  const singlesQuery = useLibraryArtistAlbumsInfinite({
    artistId: id,
    type: AlbumType.single,
    limit: 50,
  });
  const compilationsQuery = useLibraryArtistAlbumsInfinite({
    artistId: id,
    type: AlbumType.compilation,
    limit: 50,
  });

  const tracksQuery = useLibraryTracksInfinite({
    artistId: id,
    limit: 100,
    sortBy: 'year',
    sortOrder: 'desc',
  });
  // "Play" and "Shuffle" cover every song, so all of them are loaded.
  useFetchAllPages({
    hasNextPage: tracksQuery.hasNextPage === true && !tracksQuery.isPlaceholderData,
    isFetchingNextPage: tracksQuery.isFetchingNextPage,
    isError: tracksQuery.isError,
    fetchNextPage: tracksQuery.fetchNextPage,
  });
  const { playTrack } = usePlayerStore();

  // While another artist's songs are still cached as a placeholder, show none of them.
  const tracks = tracksQuery.isPlaceholderData
    ? []
    : (tracksQuery.data?.pages.flatMap((page) => page.data?.items ?? []) ?? []);
  const playableTracks = tracks.filter(hasCompleteAudio);
  const isLoadingTracks =
    tracksQuery.isPending ||
    tracksQuery.isPlaceholderData ||
    (tracksQuery.hasNextPage === true && !tracksQuery.isError);
  // A later page that failed leaves a partial list, which "Play" must not pass off as all songs.
  const isIncomplete = tracksQuery.hasNextPage === true;
  const retryTracks = () =>
    void (tracksQuery.isFetchNextPageError ? tracksQuery.fetchNextPage() : tracksQuery.refetch());
  const play = (list: ZodTrackListItem[]) => {
    const mapped = list.map(zodTrackToPlaybackTrack);
    const first = mapped[0];
    if (first) playTrack(first, mapped);
  };

  const handleDelete = async () => {
    try {
      await deleteArtist(id);
      setIsDeleteDialogOpen(false);
      navigate({ to: '/app/library/artists', replace: true });
    } catch (error) {
      console.error('Failed to delete artist:', error);
    }
  };

  const releaseTotals = [albumsQuery, epsQuery, singlesQuery, compilationsQuery].map(
    (query) => query.data?.pages[0]?.data?.total,
  );
  const releaseCount = releaseTotals.every((total) => total !== undefined)
    ? releaseTotals.reduce((sum, total) => sum + total, 0)
    : undefined;

  // A failed refetch keeps the artist already on screen
  if (!artist) {
    if (artistError) {
      return (
        <ResourceLoadError
          resource="artist"
          error={artistError}
          onRetry={() => void refetchArtist()}
        />
      );
    }
    return <DetailPageSkeleton label="Loading artist details..." />;
  }

  const bannerUrl =
    artist.banner?.url || (artist.bannerId ? `/api/images/${artist.bannerId}` : undefined);

  return (
    <div className="flex flex-col w-full min-h-full pb-8">
      <DetailHeader
        kind={artistKindLabel(artist)}
        title={artist.name}
        facts={[
          countLabel(releaseCount, 'release'),
          countLabel(
            // The placeholder is the previous artist's songs.
            tracksQuery.isPlaceholderData ? undefined : tracksQuery.data?.pages[0]?.data?.total,
            'song',
          ),
        ]}
        artworkShape="circle"
        artwork={
          artist.avatar?.url || artist.avatarId ? (
            <img
              src={artist.avatar?.url || `/api/images/${artist.avatarId}`}
              alt={artist.name}
              className="size-full object-cover"
            />
          ) : (
            <UserIcon className="size-1/2 text-muted-foreground" weight="duotone" />
          )
        }
        banner={
          bannerUrl ? (
            <div className="h-40 sm:h-48 md:h-64 w-full bg-surface/40 rounded-xl shadow-sm border border-border/50 overflow-hidden relative group">
              <img
                src={bannerUrl}
                alt="Banner"
                className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500"
              />
              <div className="absolute inset-0 bg-linear-to-t from-background/80 to-transparent" />
            </div>
          ) : undefined
        }
      />

      {/* Actions & Content */}
      <div className="px-2 mt-8 md:mt-12 flex flex-col gap-6 md:gap-8">
        <DetailActions
          onPlay={() => play(playableTracks)}
          onShuffle={() => play(shuffleArray(playableTracks))}
          playDisabled={isLoadingTracks || isIncomplete || playableTracks.length === 0}
          menu={
            <>
              <DropdownMenuItem
                className="gap-2"
                onClick={() =>
                  void shareOrCopyAppLink({
                    title: artist.name,
                    url: `${window.location.origin}/app/library/artists/${id}`,
                  })
                }
              >
                <ShareIcon size={18} /> Share
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="gap-2">
                <Link to="/app/library/artists/$id/add-content" params={{ id }}>
                  <PlusIcon size={18} /> New album
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="gap-2">
                <Link to="/app/library/artists/$id/edit" params={{ id }}>
                  <PencilIcon size={18} /> Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setIsDeleteDialogOpen(true)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <TrashIcon size={18} /> Delete
              </DropdownMenuItem>
            </>
          }
        />

        <Separator className="opacity-50 my-1 md:my-0" />

        <ArtistReleases
          title="Albums"
          query={albumsQuery}
          icon={DiscIcon}
          empty={
            <div className="py-8 md:py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10">
              <p className="text-muted-foreground text-sm font-medium">No albums yet</p>
              <Button
                variant="link"
                asChild
                className="mt-2 h-auto p-0 text-primary pointer-coarse:min-h-11"
              >
                <Link to="/app/library/artists/$id/add-content" params={{ id }}>
                  New album
                </Link>
              </Button>
            </div>
          }
        />
        <ArtistReleases title="EPs" query={epsQuery} icon={MusicNotesIcon} />
        <ArtistReleases title="Singles" query={singlesQuery} icon={MusicNoteIcon} />
        <ArtistReleases title="Compilations" query={compilationsQuery} icon={ListBulletsIcon} />

        <ArtistSongs
          key={id}
          tracks={tracks}
          playableTracks={playableTracks}
          isLoading={isLoadingTracks}
          isError={tracksQuery.isError}
          isIncomplete={isIncomplete}
          isRetrying={tracksQuery.isFetching}
          onRetry={retryTracks}
        />
      </div>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Artist</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-foreground">{artist.name}</span>? This action
              cannot be undone. Their albums and songs stay in your library; any with no other
              artist will show as Unknown artist.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="pointer-coarse:min-h-11"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="pointer-coarse:min-h-11"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Artist'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
