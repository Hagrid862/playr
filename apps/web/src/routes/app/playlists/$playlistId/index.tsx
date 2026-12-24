import { FavoritesPlaylistCover } from '@/components/playlists/FavoritesPlaylistCover';
import { DetailActions, DetailIconButton } from '@/components/library/DetailActions';
import { DetailHeader } from '@/components/library/DetailHeader';
import { SongCard } from '@/components/library/SongCard';
import { SongListHeader } from '@/components/library/SongListHeader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ContextMenuItem } from '@/components/ui/context-menu';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import {
  useDeleteLibraryPlaylist,
  useLibraryPlaylistDetail,
  useLibraryPlaylistPins,
  usePinPlaylist,
  useRemovePlaylistTrack,
  useSortPlaylistTracks,
  useUnpinPlaylist,
} from '@/hooks/api/library-playlists';
import { getTrackAudioState } from '@/lib/library/trackAudioState';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { shuffleArray } from '@/lib/playback/queue/playback-queue';
import { shareOrCopyAppLink } from '@/lib/share-app-link';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { type SortPlaylistTracksRequest, PlaylistSystemRole } from '@repo/contracts';
import {
  ArrowsDownUpIcon,
  PencilIcon,
  PlaylistIcon,
  PushPinIcon,
  PushPinSlashIcon,
  ShareIcon,
  TrashIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { DetailPageSkeleton } from '@/components/app/LoadingSkeletons';
import { PlaylistLoadError } from '@/components/playlists/PlaylistLoadError';

export const Route = createFileRoute('/app/playlists/$playlistId/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { playlistId } = Route.useParams();
  const navigate = useNavigate();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isSortConfirmOpen, setIsSortConfirmOpen] = useState(false);
  const [pendingSort, setPendingSort] = useState<SortPlaylistTracksRequest['sort'] | null>(null);
  const { data, isLoading, isError, error, refetch } = useLibraryPlaylistDetail(playlistId, {
    page: 1,
    limit: 200,
  });
  const { mutateAsync: deletePlaylist, isPending: isDeleting } = useDeleteLibraryPlaylist();
  const { mutateAsync: sortPlaylistTracks, isPending: isSorting } = useSortPlaylistTracks();
  const { mutateAsync: pinPlaylist, isPending: isPinning } = usePinPlaylist();
  const { mutateAsync: unpinPlaylist, isPending: isUnpinning } = useUnpinPlaylist();
  const { data: pinsResponse } = useLibraryPlaylistPins();
  const { mutateAsync: removePlaylistTrack } = useRemovePlaylistTrack();
  const { playTrack, addToQueue, playNext } = usePlayerStore();

  const detail = data?.data;
  const rows = detail?.tracks ?? [];
  const tracks = rows.map((r) => r.track);

  const pins = pinsResponse?.data ?? [];
  const currentPin = pins.find((pin) => pin.playlist.id === playlistId);
  const isPinned = !!currentPin;

  const handleDelete = async () => {
    if (detail?.systemRole === PlaylistSystemRole.favorites) return;
    try {
      await deletePlaylist(playlistId);
      setIsDeleteDialogOpen(false);
      toast.success('Playlist deleted');
      await navigate({ to: '/app/playlists', replace: true });
    } catch (e) {
      console.error(e);
      toast.error('Could not delete playlist');
    }
  };

  const handleRemoveTrack = async (trackId: string) => {
    try {
      await removePlaylistTrack({ playlistId, trackId });
      toast.success('Removed from playlist');
    } catch (e) {
      console.error(e);
      // The mutation's shared error handling shows the reason.
    }
  };

  const handleSortDialogOpenChange = (open: boolean) => {
    setIsSortConfirmOpen(open);
    if (!open) {
      setPendingSort(null);
    }
  };

  const openSortConfirm = (sort: SortPlaylistTracksRequest['sort']) => {
    setPendingSort(sort);
    setIsSortConfirmOpen(true);
  };

  const handleConfirmSort = async () => {
    if (!pendingSort) return;
    try {
      await sortPlaylistTracks({ playlistId, body: { sort: pendingSort } });
      toast.success('Playlist order updated');
      setIsSortConfirmOpen(false);
      setPendingSort(null);
    } catch (e) {
      console.error(e);
      toast.error('Could not update playlist order');
    }
  };

  // The playlist response carries no audio files, so only a track known to be unplayable is left out
  const playableTracks = tracks.filter((track) => {
    const { isProcessing, isFailed } = getTrackAudioState(track);
    return !isProcessing && !isFailed;
  });

  const handlePin = async () => {
    if (isPinned && currentPin) {
      try {
        await unpinPlaylist(currentPin.id);
        toast.success('Playlist unpinned');
      } catch {
        toast.error('Could not unpin playlist');
      }
    } else {
      try {
        await pinPlaylist({ playlistId });
        toast.success('Playlist pinned');
      } catch {
        toast.error('Could not pin playlist');
      }
    }
  };

  const playPlaylist = (list: typeof playableTracks) => {
    const mapped = list.map((t) => zodTrackToPlaybackTrack(t));
    const first = mapped[0];
    if (first) playTrack(first, mapped);
  };

  // A failed refetch keeps the playlist already on screen
  if (isError && !detail) {
    return <PlaylistLoadError error={error} onRetry={() => void refetch()} />;
  }

  if (isLoading || !detail) {
    return <DetailPageSkeleton label="Loading playlist…" />;
  }

  const handleShare = () =>
    shareOrCopyAppLink({
      title: detail.name,
      url: `${window.location.origin}/app/playlists/${detail.id}`,
    });

  const coverUrl =
    detail.cover?.url != null && detail.cover.url !== '' ? detail.cover.url : undefined;

  return (
    <div className="flex flex-col w-full min-h-full pb-8">
      <DetailHeader
        kind="Playlist"
        title={detail.name}
        facts={[`${detail.totalTracks} ${detail.totalTracks === 1 ? 'song' : 'songs'}`]}
        glowUrl={coverUrl}
        artwork={
          detail.systemRole === PlaylistSystemRole.favorites ? (
            <FavoritesPlaylistCover />
          ) : coverUrl ? (
            <img src={coverUrl} alt={detail.name} className="size-full object-cover" />
          ) : (
            <PlaylistIcon className="size-1/2 text-muted-foreground" weight="duotone" />
          )
        }
      />

      <div className="px-4 sm:px-6 mt-8 sm:mt-12 flex flex-col gap-6 sm:gap-8">
        <DetailActions
          onPlay={() => playPlaylist(playableTracks)}
          onShuffle={() => playPlaylist(shuffleArray(playableTracks))}
          playDisabled={playableTracks.length === 0}
          menuLabel="Playlist actions"
          menu={
            detail.systemRole !== PlaylistSystemRole.favorites ? (
              <>
                <DropdownMenuItem className="gap-2" onClick={() => void handleShare()}>
                  <ShareIcon size={18} /> Share
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2" disabled={detail.totalTracks < 2}>
                    <ArrowsDownUpIcon size={18} /> Reorder
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-52">
                    <DropdownMenuItem onClick={() => openSortConfirm('addedAt_asc')}>
                      Added first
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openSortConfirm('addedAt_desc')}>
                      Added last
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem asChild className="gap-2">
                  <Link to="/app/playlists/$playlistId/edit" params={{ playlistId: detail.id }}>
                    <PencilIcon size={18} /> Edit
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="gap-2 text-destructive focus:text-destructive"
                  onClick={() => setIsDeleteDialogOpen(true)}
                >
                  <TrashIcon size={18} /> Delete
                </DropdownMenuItem>
              </>
            ) : null
          }
        >
          <DetailIconButton
            aria-label={isPinned ? 'Unpin playlist' : 'Pin playlist'}
            className="pointer-coarse:size-11"
            disabled={isPinning || isUnpinning}
            onClick={() => void handlePin()}
          >
            {isPinned ? (
              <PushPinIcon size={20} className="sm:size-5" weight="fill" />
            ) : (
              <PushPinSlashIcon size={20} className="sm:size-5" />
            )}
          </DetailIconButton>
        </DetailActions>

        <Separator className="opacity-50" />

        <div className="flex flex-col gap-6 px-0 md:px-2">
          <div className="flex items-center justify-between">
            <h3 className="heading-section text-foreground">Tracks</h3>
          </div>

          {tracks.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10">
              <p className="text-muted-foreground text-sm font-medium">
                No tracks in this playlist yet.
              </p>
            </div>
          ) : (
            <div className="flex flex-col">
              <SongListHeader />
              <div className="flex flex-col">
                {rows.map((row, i) => {
                  const track = row.track;
                  const { isProcessing, isFailed } = getTrackAudioState(track);
                  const trackArtworkUrl =
                    track.album?.cover?.url != null && track.album.cover.url !== ''
                      ? track.album.cover.url
                      : undefined;
                  return (
                    <SongCard
                      key={`${track.id}-${i}`}
                      id={track.id}
                      trackNumber={i + 1}
                      title={track.title}
                      artists={track.artists}
                      duration={track.duration}
                      explicit={track.explicit}
                      isProcessing={isProcessing}
                      isFailed={isFailed}
                      artworkUrl={trackArtworkUrl}
                      artworkPlaceholder
                      onClick={() =>
                        playTrack(
                          zodTrackToPlaybackTrack(track),
                          playableTracks.map((t) => zodTrackToPlaybackTrack(t)),
                        )
                      }
                      onAddToQueue={() => addToQueue(zodTrackToPlaybackTrack(track))}
                      onPlayNext={() => playNext(zodTrackToPlaybackTrack(track))}
                      extraMenu={
                        <ContextMenuItem
                          className="gap-2"
                          variant="destructive"
                          onClick={() => void handleRemoveTrack(track.id)}
                        >
                          <XCircleIcon size={16} />
                          Remove from playlist
                        </ContextMenuItem>
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {detail.systemRole !== PlaylistSystemRole.favorites ? (
        <>
          <AlertDialog open={isSortConfirmOpen} onOpenChange={handleSortDialogOpenChange}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Change track order?</AlertDialogTitle>
                <AlertDialogDescription>
                  Sorting will permanently change the track order in this playlist. Your current
                  manual order cannot be restored automatically. Continue?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="pointer-coarse:h-11" disabled={isSorting}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  className="pointer-coarse:h-11"
                  disabled={isSorting}
                  onClick={(e) => {
                    e.preventDefault();
                    void handleConfirmSort();
                  }}
                >
                  {isSorting ? 'Updating…' : 'Continue'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete playlist?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will remove{' '}
                  <span className="font-medium text-foreground">{detail.name}</span> from your
                  library. Tracks stay in your library.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="pointer-coarse:h-11" disabled={isDeleting}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  className="pointer-coarse:h-11"
                  disabled={isDeleting}
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete();
                  }}
                >
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
    </div>
  );
}
