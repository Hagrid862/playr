import { Button } from '@/components/ui/button';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { MusicNotesIcon, PauseIcon, PlayIcon } from '@phosphor-icons/react';
import { useState } from 'react';

/**
 * Resume card for the track the player already holds (persisted or synced from the server).
 *
 * Whether to show it is decided once, when a track first appears: only a paused one qualifies.
 * Starting or pausing music from Home therefore never inserts the card and shifts the grid under
 * the pointer, and the card stays (keeping focus) after Resume is pressed.
 */
export function HomeContinueListening() {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const [offered, setOffered] = useState<boolean | null>(null);

  if (offered === null && currentTrack) {
    setOffered(!isPlaying);
  }

  if (!offered || !currentTrack) return null;

  const action = isPlaying ? 'Pause' : 'Resume';

  return (
    <section className="px-4">
      <h2 className="heading-section mb-4 text-foreground">Continue listening</h2>
      <div className="flex max-w-xl items-center gap-4 rounded-lg border border-border/50 bg-muted/30 p-3">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
          {currentTrack.albumArt ? (
            <img src={currentTrack.albumArt} alt="" className="size-full object-cover" />
          ) : (
            <MusicNotesIcon className="size-1/2 text-muted-foreground" weight="duotone" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{currentTrack.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {currentTrack.artists.join(', ')}
          </p>
        </div>
        <Button size="lg" onClick={togglePlay} aria-label={`${action} ${currentTrack.title}`}>
          {isPlaying ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
          {action}
        </Button>
      </div>
    </section>
  );
}
