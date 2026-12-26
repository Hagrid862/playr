import { DetailActions, DetailIconButton } from '@/components/library/DetailActions';
import { DetailHeader } from '@/components/library/DetailHeader';
import { AudioProcessingStatus } from '@/components/library/import-status/AudioProcessingStatus';
import { SongCard } from '@/components/library/SongCard';
import { SongListHeader } from '@/components/library/SongListHeader';
import { AlbumFavoriteStarGlyph } from '@/components/library/albums/AlbumFavoriteStarGlyph';
import { AddAlbumToPlaylistDropdownSubmenu } from '@/components/playlists/AddAlbumToPlaylistDropdownSubmenu';
import { AddToPlaylistSubmenu } from '@/components/playlists/AddToPlaylistSubmenu';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDeleteLibraryAlbum } from '@/hooks/api/library-albums/useDeleteLibraryAlbum';
import { useLibraryAlbum } from '@/hooks/api/library-albums/useLibraryAlbum';
import { useDeleteLibraryTrack } from '@/hooks/api/library-tracks/useDeleteLibraryTrack';
import { useAlbumLibraryActions } from '@/hooks/useAlbumLibraryActions';
import { UNKNOWN_ALBUM_LABEL, UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import {
  albumTypeDisplayName,
  buildGenreMiddleSegment,
  genreNamesFromAlbumGenres,
} from '@/lib/library/albumDetailMeta';
import { getTrackAudioState } from '@/lib/library/trackAudioState';
import { formatTotalDuration, releaseYear } from '@/lib/format-time';
import { hasCompleteAudio } from '@/lib/library/audioProcessingSummary';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { shuffleArray } from '@/lib/playback/queue/playback-queue';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { AlbumSystemKind } from '@repo/contracts';
import { DiscIcon, PencilIcon, ShareIcon, TrashIcon } from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/ConfirmDialog';
import { DetailPageSkeleton } from '@/components/app/LoadingSkeletons';
import { ResourceLoadError } from '@/components/app/ResourceLoadError';

export const Route = createFileRoute('/app/library/albums/$id/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [keepTracksOnDelete, setKeepTracksOnDelete] = useState(false);
  const [trackToDelete, setTrackToDelete] = useState<{ id: string; title: string } | null>(null);

  const { data: albumResponse, error, refetch } = useLibraryAlbum(id);
  const { mutateAsync: deleteAlbum, isPending: isDeleting } = useDeleteLibraryAlbum();
  const { mutateAsync: deleteTrack, isPending: isDeletingTrack } = useDeleteLibraryTrack();

  const albumName = albumResponse?.data?.name ?? '';
  const {
    allInFavorites,
    favoritesMembershipPending,
    noLibraryTracks,
    favoritesActionDisabled,
    toggleAlbumFavorites,
    shareAlbum,
    isFavoritesMutating,
  } = useAlbumLibraryActions({
    albumId: id,
    albumName,
  });

  const favoriteTooltip = noLibraryTracks
    ? 'Add songs to this album in your library first'
    : favoritesMembershipPending
      ? 'Checking favorites…'
      : allInFavorites
        ? 'Remove from favorites'
        : 'Add to favorites';

  const { playTrack, addToQueue, playNext } = usePlayerStore();

  const album = albumResponse?.data;

  const handleDelete = async () => {
    try {
      await deleteAlbum({ id, keepTracks: keepTracksOnDelete });
      setIsDeleteDialogOpen(false);
      setKeepTracksOnDelete(false);
      navigate({ to: '/app/library/albums', replace: true });
      toast.success('Album deleted successfully');
    } catch (error) {
      console.error('Failed to delete album:', error);
      toast.error('Failed to delete album');
    }
  };

  const handleDeleteTrack = async () => {
    if (!trackToDelete) return;
    try {
      await deleteTrack(trackToDelete.id);
      setTrackToDelete(null);
      toast.success('Track deleted successfully');
    } catch (error) {
      console.error('Failed to delete track:', error);
      toast.error('Failed to delete track');
    }
  };

  // A failed refetch keeps the album already on screen
  if (!album) {
    if (error) {
      return <ResourceLoadError resource="album" error={error} onRetry={() => void refetch()} />;
    }
    return <DetailPageSkeleton label="Loading album details..." />;
  }

  const genreNames = genreNamesFromAlbumGenres(album.genres);
  const genreMiddle = buildGenreMiddleSegment(genreNames);
  const trackCount = album.tracks?.length ?? 0;
  const totalDuration = formatTotalDuration(
    (album.tracks ?? []).reduce((sum, track) => sum + track.duration, 0),
  );
  const typeLabel = albumTypeDisplayName(album.type);

  const genreMiddleEl = genreMiddle.showTooltip ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="cursor-default underline decoration-dotted underline-offset-2"
          aria-label={`Genres: ${genreMiddle.tooltipLines.join(', ')}`}
        >
          {genreMiddle.text}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8} className="max-w-xs px-3 pt-2.5 pb-2">
        <div className="flex flex-col gap-1 text-left text-sm">
          {genreMiddle.tooltipLines.map((line, i) => (
            <span key={`${i}-${line}`}>{line}</span>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  ) : (
    <span>{genreMiddle.text}</span>
  );

  const playableTracks = [...(album.tracks ?? [])]
    .sort((a, b) => {
      if (a.diskNumber !== b.diskNumber) return (a.diskNumber || 1) - (b.diskNumber || 1);
      return (a.trackNumber || 0) - (b.trackNumber || 0);
    })
    .filter(hasCompleteAudio)
    .map((t) => ({ ...t, album }));
  const playAlbum = (tracks: typeof playableTracks) => {
    const mapped = tracks.map((t) => zodTrackToPlaybackTrack(t));
    const first = mapped[0];
    if (first) playTrack(first, mapped);
  };

  return (
    <div className="flex flex-col w-full min-h-full pb-8">
      <DetailHeader
        kind={typeLabel}
        title={album.name}
        facts={[
          genreMiddleEl,
          releaseYear(album.releaseDate),
          trackCount > 0 ? `${trackCount} ${trackCount === 1 ? 'song' : 'songs'}` : null,
          totalDuration,
        ]}
        glowUrl={album.cover?.url ?? undefined}
        artwork={
          album.cover?.url ? (
            <img src={album.cover.url} alt={album.name} className="size-full object-cover" />
          ) : (
            <DiscIcon className="size-1/2 text-muted-foreground" weight="duotone" />
          )
        }
        subtitle={
          <>
            {album.artists && album.artists.length > 0 ? (
              album.artists.map((artist, i) => (
                <span key={artist.id} className="flex min-w-0 max-w-full items-center">
                  <Link
                    to="/app/library/artists/$id"
                    params={{ id: artist.id }}
                    className="min-w-0 wrap-anywhere hover:text-primary transition-colors hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center pointer-coarse:justify-center pointer-coarse:underline pointer-coarse:underline-offset-4"
                  >
                    {artist.name}
                  </Link>
                  {/* Touch: underlines set the names apart, so no bullet is left at a line's end. */}
                  {i < album.artists!.length - 1 && (
                    <span className="ml-1.5 pointer-coarse:hidden">•</span>
                  )}
                </span>
              ))
            ) : (
              <span className="text-muted-foreground">{UNKNOWN_ARTIST_LABEL}</span>
            )}
          </>
        }
      />

      {/* Actions & Content */}
      <div className="px-4 sm:px-6 mt-8 sm:mt-12 flex flex-col gap-6 sm:gap-8">
        <DetailActions
          onPlay={() => playAlbum(playableTracks)}
          onShuffle={() => playAlbum(shuffleArray(playableTracks))}
          playDisabled={playableTracks.length === 0}
          menuLabel="Album actions"
          menu={
            <>
              <AddAlbumToPlaylistDropdownSubmenu albumId={album.id} />
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2" onClick={() => void shareAlbum()}>
                <ShareIcon size={18} /> Share
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {album.systemKind === AlbumSystemKind.none ? (
                <DropdownMenuItem asChild className="gap-2">
                  <Link to="/app/library/albums/$id/edit" params={{ id: album.id }}>
                    <PencilIcon size={18} /> Edit
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onClick={() => setIsDeleteDialogOpen(true)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <TrashIcon size={18} /> Delete
              </DropdownMenuItem>
            </>
          }
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <DetailIconButton
                disabled={favoritesActionDisabled}
                aria-label={favoriteTooltip}
                onClick={() => void toggleAlbumFavorites()}
              >
                {isFavoritesMutating ? (
                  <Spinner className="size-4 sm:size-5 text-muted-foreground" />
                ) : (
                  <AlbumFavoriteStarGlyph allInFavorites={allInFavorites} />
                )}
              </DetailIconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">{favoriteTooltip}</TooltipContent>
          </Tooltip>
        </DetailActions>

        <AudioProcessingStatus tracks={album.tracks ?? []} />

        <Separator className="opacity-50" />

        {/* Tracks List */}
        <div className="flex flex-col gap-6 px-0 md:px-2">
          <div className="flex items-center justify-between">
            <h3 className="heading-section text-foreground">Tracks</h3>
          </div>

          {!album.tracks || album.tracks.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10">
              <p className="text-muted-foreground text-sm font-medium">No tracks available</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Header Row */}
              <SongListHeader />

              <div className="flex flex-col gap-6">
                {(() => {
                  const tracks = album.tracks || [];
                  const discs = [...new Set(tracks.map((t) => t.diskNumber || 1))].sort(
                    (a, b) => a - b,
                  );
                  const hasMultipleDiscs = discs.length > 1;

                  return discs.map((discNumber) => {
                    const discTracks = tracks
                      .filter((t) => (t.diskNumber || 1) === discNumber)
                      .sort((a, b) => (a.trackNumber || 0) - (b.trackNumber || 0));

                    if (discTracks.length === 0) return null;

                    return (
                      <div key={discNumber} className="flex flex-col gap-2">
                        {hasMultipleDiscs && (
                          <div className="flex items-center gap-4 px-4 py-2 mt-4 first:mt-0">
                            <DiscIcon size={20} className="text-primary" weight="duotone" />
                            <h4 className="heading-group text-foreground">Disc {discNumber}</h4>
                          </div>
                        )}
                        <div className="flex flex-col">
                          {discTracks.map((track, i) => {
                            const { isProcessing, isFailed } = getTrackAudioState(track);

                            return (
                              <SongCard
                                key={track.id}
                                id={track.id}
                                trackNumber={track.trackNumber || i + 1}
                                title={track.title}
                                artists={track.artists}
                                duration={track.duration}
                                explicit={track.explicit}
                                isProcessing={isProcessing}
                                isFailed={isFailed}
                                onClick={() =>
                                  playTrack(
                                    zodTrackToPlaybackTrack(track),
                                    discTracks
                                      .filter(hasCompleteAudio)
                                      .map((t) => zodTrackToPlaybackTrack(t)),
                                  )
                                }
                                onEdit={(songId) =>
                                  navigate({
                                    to: '/app/library/albums/$id/songs/$songId/edit',
                                    params: { id, songId },
                                  })
                                }
                                onDelete={(trackInfo) => setTrackToDelete(trackInfo)}
                                onAddToQueue={() => addToQueue(zodTrackToPlaybackTrack(track))}
                                onPlayNext={() => playNext(zodTrackToPlaybackTrack(track))}
                                extraMenu={<AddToPlaylistSubmenu trackId={track.id} />}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={isDeleteDialogOpen}
        onOpenChange={(open) => {
          setIsDeleteDialogOpen(open);
          if (!open) setKeepTracksOnDelete(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Album</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-foreground">{album.name}</span>? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex items-start gap-3">
              <Checkbox
                id="keep-tracks"
                className="pointer-coarse:after:-inset-3.5"
                checked={keepTracksOnDelete}
                onCheckedChange={(v) => setKeepTracksOnDelete(v === true)}
              />
              <div className="grid gap-1.5 leading-none">
                <Label htmlFor="keep-tracks" className="cursor-pointer font-medium">
                  Keep tracks
                </Label>
                <p className="text-muted-foreground text-sm">
                  When checked, songs stay in your library and move to{' '}
                  <span className="font-medium text-foreground">{UNKNOWN_ALBUM_LABEL}</span>. When
                  unchecked, the album and its songs are removed.
                </p>
              </div>
            </div>
            {keepTracksOnDelete ? (
              <Alert>
                <AlertDescription className="text-sm">
                  Tracks will be unlinked from this album and grouped under{' '}
                  <span className="font-medium">{UNKNOWN_ALBUM_LABEL}</span> in your library.
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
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
              {isDeleting ? 'Deleting...' : 'Delete Album'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!trackToDelete}
        onOpenChange={(open) => !open && setTrackToDelete(null)}
        title="Delete Track"
        description={
          <>
            Are you sure you want to delete{' '}
            <span className="font-semibold text-foreground">{trackToDelete?.title}</span>? This
            action cannot be undone.
          </>
        }
        confirmLabel="Delete Track"
        pendingLabel="Deleting..."
        isPending={isDeletingTrack}
        onConfirm={handleDeleteTrack}
      />
    </div>
  );
}
