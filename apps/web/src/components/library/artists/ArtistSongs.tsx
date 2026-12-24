import { SongCard } from '@/components/library/SongCard';
import { AddToPlaylistSubmenu } from '@/components/playlists/AddToPlaylistSubmenu';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { getTrackAudioState } from '@/lib/library/trackAudioState';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { usePlayerStore } from '@/stores/player-store/player.store';
import type { ZodTrackListItem } from '@repo/contracts';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

const COLLAPSED_COUNT = 10;

/** An artist's songs in the library, the first few until asked for all of them. */
export function ArtistSongs({
  tracks,
  playableTracks,
  isLoading,
  isError,
  isIncomplete,
  isRetrying,
  onRetry,
}: {
  tracks: ZodTrackListItem[];
  /** What plays on after the chosen song. */
  playableTracks: ZodTrackListItem[];
  isLoading: boolean;
  isError: boolean;
  /** Some songs are not loaded. */
  isIncomplete: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  const navigate = useNavigate();
  const { playTrack, addToQueue, playNext } = usePlayerStore();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? tracks : tracks.slice(0, COLLAPSED_COUNT);

  let errorMessage = 'Could not load songs.';
  if (tracks.length > 0) {
    errorMessage = isIncomplete ? 'Could not load all songs.' : 'Could not refresh songs.';
  }

  const renderContent = () => {
    if (isLoading && tracks.length === 0) {
      return (
        <div className="flex justify-center py-8">
          <Spinner className="size-6 text-primary" aria-label="Loading songs" />
        </div>
      );
    }

    if (tracks.length === 0) {
      // The alert above says why there are none.
      if (isError) return null;

      return (
        <div className="py-8 md:py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10">
          <p className="text-muted-foreground text-sm font-medium">No songs yet</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col">
        {shown.map((track, i) => {
          const { isProcessing, isFailed } = getTrackAudioState(track);

          return (
            <SongCard
              key={track.id}
              id={track.id}
              trackNumber={i + 1}
              title={track.title}
              artists={track.artists}
              duration={track.duration}
              explicit={track.explicit}
              artworkUrl={track.album?.cover?.url}
              artworkPlaceholder
              isProcessing={isProcessing}
              isFailed={isFailed}
              onClick={() =>
                playTrack(
                  zodTrackToPlaybackTrack(track),
                  playableTracks.map(zodTrackToPlaybackTrack),
                )
              }
              onEdit={(songId) =>
                void navigate({
                  to: '/app/library/albums/$id/songs/$songId/edit',
                  params: { id: track.albumId, songId },
                })
              }
              onAddToQueue={() => addToQueue(zodTrackToPlaybackTrack(track))}
              onPlayNext={() => playNext(zodTrackToPlaybackTrack(track))}
              extraMenu={<AddToPlaylistSubmenu trackId={track.id} />}
            />
          );
        })}
      </div>
    );
  };

  return (
    <section className="flex flex-col gap-4">
      <h3 className="heading-section text-foreground">Songs</h3>
      {isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-destructive">{errorMessage}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="pointer-coarse:min-h-11 pointer-coarse:px-4"
            disabled={isRetrying}
            onClick={onRetry}
          >
            Try again
          </Button>
        </div>
      ) : null}
      {renderContent()}
      {tracks.length > COLLAPSED_COUNT ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-center pointer-coarse:min-h-11 pointer-coarse:px-4"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? 'Show less' : `Show all ${tracks.length} songs`}
        </Button>
      ) : null}
    </section>
  );
}
