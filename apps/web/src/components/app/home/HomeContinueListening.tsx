import { Button } from '@/components/ui/button';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { shouldClaimActiveDevice } from '@/stores/player-store/player-store.utils';
import { PauseIcon, PlayIcon } from '@phosphor-icons/react';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { useState } from 'react';

/**
 * Resume card for the track the player already holds.
 *
 * Whether to show it is decided once per track session. A persisted track says nothing about
 * playback (`isPlaying` is not stored), so it waits for the server state (`playbackVersion > 0`);
 * otherwise "Pause" could appear and stop music playing on another device. Music already playing
 * never qualifies. Starting or pausing music from Home therefore never inserts the card and shifts
 * the grid under the pointer, and the card stays (keeping focus) after Resume is pressed.
 *
 * The card goes away for good once another device plays, so it never offers to stop that music.
 */
export function HomeContinueListening({ onLeave }: { onLeave: () => void }) {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const playbackVersion = usePlayerStore((state) => state.playbackVersion);
  const activeDeviceId = usePlayerStore((state) => state.activeDeviceId);
  const localDeviceId = usePlayerStore((state) => state.localPlaybackDeviceId);
  const isOtherDevice = !shouldClaimActiveDevice(activeDeviceId, localDeviceId);
  const [offered, setOffered] = useState<boolean | null>(null);

  if (!currentTrack) {
    if (offered !== null) setOffered(null);
  } else if (offered === null) {
    if (isPlaying) setOffered(false);
    else if (playbackVersion > 0) setOffered(true);
  } else if (offered && isPlaying && isOtherDevice) {
    setOffered(false);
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
            <ENTITY_ICONS.track className="size-1/2 text-muted-foreground" weight="duotone" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{currentTrack.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {currentTrack.artists.join(', ')}
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-11 min-w-11"
          onClick={() => {
            // Resuming on another device removes the card, so move focus out of it first.
            if (isOtherDevice) onLeave();
            togglePlay();
          }}
          aria-label={`${action} ${currentTrack.title}`}
        >
          {isPlaying ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
          {/* Icon only on phones, so the title keeps the width. */}
          <span className="hidden sm:inline">{action}</span>
        </Button>
      </div>
    </section>
  );
}
