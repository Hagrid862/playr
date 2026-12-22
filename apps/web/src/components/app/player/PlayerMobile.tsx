import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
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
  } = usePlayerStore();

  const trackTitle = currentTrack?.title || 'No track selected';
  const coverUrl = currentTrack?.albumArt;
  const isFavorited = playbackFavorited === 'favorited';
  const isRepeatEnabled = repeatMode !== 'off';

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
    <div className="w-full h-full flex flex-col justify-center gap-1 px-3">
      <div className="flex items-center gap-2">
        {/* Track Cover */}
        <div className="h-9 w-9 shrink-0 bg-muted rounded-md flex items-center justify-center overflow-hidden border border-foreground/10 shadow-md">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" role="presentation" />
          ) : (
            <MusicNotesIcon size={16} className="text-muted-foreground/85" />
          )}
        </div>

        {/* Track Info */}
        <div className="flex-1 min-w-0">
          <div className="text-foreground font-semibold text-[13px] leading-tight truncate">
            {trackTitle}
          </div>
          <div className="text-foreground/50 text-[11px] tabular-nums font-medium leading-tight truncate">
            {compact ? (
              <>
                {currentTrack?.artists?.join(', ')}
                <span className="mx-1 text-foreground/30">•</span>
                {formatTime(currentTime)} <span className="text-foreground/30">/</span>{' '}
                {formatTimeLeft(currentTime, duration)}
              </>
            ) : (
              <>
                {formatTime(currentTime)} <span className="text-foreground/30">/</span>{' '}
                {formatTimeLeft(currentTime, duration)}
              </>
            )}
          </div>
        </div>

        {/* Transport Controls — shown only when not compact (medium screens) */}
        {!compact && (
          <>
            <Button
              size="icon"
              aria-label="Toggle Shuffle"
              className={cn(
                'active:scale-95 shrink-0 h-7 w-7 rounded-full bg-transparent',
                isShuffled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-foreground/40 hover:text-foreground',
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
              className={cn(
                'active:scale-95 shrink-0 h-7 w-7 rounded-full bg-transparent',
                isRepeatEnabled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-foreground/40 hover:text-foreground',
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
          disabled={!currentTrack || playbackVersion === 0}
          className={cn(
            'active:scale-95 shrink-0 h-8 w-8 rounded-full',
            isFavorited
              ? 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-300'
              : 'text-foreground/40 hover:text-foreground',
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
            className="active:scale-95 shrink-0 h-7 w-7 rounded-full text-foreground/60 hover:text-foreground bg-transparent"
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
          className="active:scale-95 shrink-0 h-8 w-8 rounded-full text-foreground hover:bg-foreground/10"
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

        {!compact && (
          <Button
            size="icon"
            aria-label="Next Track"
            className="active:scale-95 shrink-0 h-7 w-7 rounded-full text-foreground/60 hover:text-foreground bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              nextTrack();
            }}
          >
            <SkipForwardIcon size={16} weight="fill" />
          </Button>
        )}
      </div>

      {/* Progress Slider (Hidden on mobile) */}
      {!compact && (
        <Slider
          value={currentTime}
          max={duration || 100}
          step={1}
          showThumb={false}
          onChange={(newTime) => setCurrentTime(newTime)}
          className="w-full"
        />
      )}
    </div>
  );
}
