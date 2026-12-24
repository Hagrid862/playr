import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { SEEK_KEY_STEP, useCommitSeek } from '@/hooks/use-commit-seek';
import { emitFavoriteStateSync } from '@/lib/playback/sync/playback-sync';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import {
  MusicNotesIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  StarIcon,
} from '@phosphor-icons/react';
import { useRef } from 'react';
import { toast } from 'sonner';

interface PlayerMobileProps {
  formatTime: (time: number) => string;
  formatTimeLeft: (time: number, total: number) => string;
  /** When true, only shows essential controls (fav + play). When false, shows full transport controls. */
  compact?: boolean;
}

export function PlayerMobile({ formatTime, formatTimeLeft, compact = true }: PlayerMobileProps) {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    playbackFavorited,
    playbackVersion,
    currentTime,
    duration,
    setCurrentTime,
    nextTrack,
    previousTrack,
    repeatMode,
    toggleRepeatMode,
    isShuffled,
    toggleShuffle,
    setPlayerExpanded,
  } = usePlayerStore();
  const commitSeek = useCommitSeek();
  const latestSeekTimeRef = useRef<number | null>(null);

  const trackTitle = currentTrack?.title || 'No track selected';
  const coverUrl = currentTrack?.albumArt;
  const isFavorited = playbackFavorited === 'favorited';
  const isRepeatEnabled = repeatMode !== 'off';
  const artists = currentTrack?.artists?.join(', ');
  const progress = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  const handleFavorite = async () => {
    if (!currentTrack || playbackVersion === 0) return;
    const prev = playbackFavorited;
    const next = prev === 'favorited' ? 'not-set' : 'favorited';
    usePlayerStore.setState({ playbackFavorited: next });
    try {
      await emitFavoriteStateSync(next);
    } catch (e) {
      console.error(e);
      usePlayerStore.setState({ playbackFavorited: prev });
      toast.error('Could not update favorite');
    }
  };

  return (
    <div
      className={cn(
        'w-full h-full flex flex-col justify-center gap-1 px-3',
        // Touch: two 44px rows do not fit the bar, so the seek slider moves beside the controls
        !compact && 'pointer-coarse:flex-row pointer-coarse:items-center pointer-coarse:gap-3',
      )}
    >
      <div className="flex items-center gap-2 pointer-coarse:min-w-0 pointer-coarse:flex-1 pointer-coarse:gap-0.5">
        {/* Cover and title open the full player */}
        <button
          type="button"
          aria-label={currentTrack ? `Open player: ${trackTitle}` : 'Open player'}
          disabled={!currentTrack}
          className="flex h-11 flex-1 min-w-0 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={(e) => {
            e.stopPropagation();
            setPlayerExpanded(true);
          }}
        >
          <span className="h-9 w-9 shrink-0 bg-muted rounded-md flex items-center justify-center overflow-hidden border border-foreground/10 shadow-md">
            {coverUrl ? (
              <img src={coverUrl} alt="" className="size-full object-cover" role="presentation" />
            ) : (
              <MusicNotesIcon size={16} className="text-muted-foreground" />
            )}
          </span>

          <span className="flex-1 min-w-0">
            <span className="block text-foreground font-semibold text-[13px] leading-tight truncate">
              {trackTitle}
            </span>
            <span className="block text-muted-foreground text-xs tabular-nums leading-tight truncate">
              {compact
                ? artists
                : `${formatTime(currentTime)} / ${formatTimeLeft(currentTime, duration)}`}
            </span>
          </span>
        </button>

        {/* Transport Controls — shown only when not compact (medium screens) */}
        {!compact && (
          <>
            <Button
              size="icon"
              aria-label="Toggle Shuffle"
              aria-pressed={isShuffled}
              className={cn(
                'active:scale-95 shrink-0 h-7 w-7 pointer-coarse:size-11 rounded-full bg-transparent',
                isShuffled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={(e) => {
                e.stopPropagation();
                toggleShuffle();
              }}
            >
              <ShuffleIcon size={14} />
            </Button>
            <Button
              size="icon"
              aria-label={repeatMode === 'one' ? 'Repeat Once' : 'Toggle Repeat'}
              aria-pressed={isRepeatEnabled}
              className={cn(
                'active:scale-95 shrink-0 h-7 w-7 pointer-coarse:size-11 rounded-full bg-transparent',
                isRepeatEnabled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={(e) => {
                e.stopPropagation();
                toggleRepeatMode();
              }}
            >
              {repeatMode === 'one' ? <RepeatOnceIcon size={14} /> : <RepeatIcon size={14} />}
            </Button>
          </>
        )}

        {/* Favorite Button */}
        <Button
          size="icon"
          variant="ghost"
          aria-label="Favorite"
          aria-pressed={isFavorited}
          disabled={!currentTrack || playbackVersion === 0}
          className={cn(
            'active:scale-95 shrink-0 h-8 w-8 pointer-coarse:size-11 rounded-full',
            // The narrowest phones need the room for the title; the full player has the star
            compact && 'max-[359px]:hidden',
            isFavorited
              ? 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-300'
              : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={(e) => {
            e.stopPropagation();
            void handleFavorite();
          }}
        >
          <StarIcon size={16} weight={isFavorited ? 'fill' : 'regular'} />
        </Button>

        {/* Transport: prev/next flanking play on the far right */}
        {!compact && (
          <Button
            size="icon"
            aria-label="Previous Track"
            disabled={!currentTrack}
            className="active:scale-95 shrink-0 h-7 w-7 pointer-coarse:size-11 rounded-full text-foreground/60 hover:text-foreground bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              previousTrack();
            }}
          >
            <SkipBackIcon size={16} weight="fill" />
          </Button>
        )}

        {/* Play/Pause Button — always on the far right */}
        <Button
          size="icon"
          variant="ghost"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          disabled={!currentTrack}
          className="active:scale-95 shrink-0 h-8 w-8 pointer-coarse:size-11 rounded-full text-foreground hover:bg-foreground/10"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
        >
          {isPlaying ? (
            <PauseIcon size={18} weight="fill" />
          ) : (
            <PlayIcon size={18} weight="fill" className="ml-0.5" />
          )}
        </Button>

        <Button
          size="icon"
          aria-label="Next Track"
          disabled={!currentTrack}
          className="active:scale-95 shrink-0 h-7 w-7 pointer-coarse:size-11 rounded-full text-foreground/60 hover:text-foreground bg-transparent"
          onClick={(e) => {
            e.stopPropagation();
            nextTrack();
          }}
        >
          <SkipForwardIcon size={16} weight="fill" />
        </Button>
      </div>

      {compact ? (
        <div aria-hidden className="h-0.5 rounded-full bg-foreground/10 overflow-hidden">
          <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
      ) : (
        <Slider
          value={currentTime}
          max={duration || 100}
          step={1}
          showThumb={false}
          aria-label="Seek"
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          keyboardStep={SEEK_KEY_STEP}
          onKeyboardCommit={commitSeek}
          onChange={(newTime) => {
            latestSeekTimeRef.current = newTime;
            setCurrentTime(newTime);
          }}
          onPointerUp={() => {
            if (latestSeekTimeRef.current !== null) commitSeek(latestSeekTimeRef.current);
            latestSeekTimeRef.current = null;
          }}
          className="w-full pointer-coarse:w-1/4 pointer-coarse:shrink-0"
        />
      )}
    </div>
  );
}
