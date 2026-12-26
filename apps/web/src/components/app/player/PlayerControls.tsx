import { Button } from '@/components/ui/button';
import { usePlayerStore } from '@/stores/player-store/player.store';
import {
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '@phosphor-icons/react';

export function PlayerControls() {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    nextTrack,
    previousTrack,
    repeatMode,
    toggleRepeatMode,
    isShuffled,
    toggleShuffle,
  } = usePlayerStore();

  const isRepeatEnabled = repeatMode !== 'off';

  return (
    <div
      aria-label="Player Controls"
      className="flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-foreground/8 shadow-lg h-14"
      style={{ borderRadius: '2rem 0.5rem 0.5rem 2rem' }}
    >
      <Button
        size="icon"
        aria-label="Toggle Shuffle"
        aria-pressed={isShuffled}
        className={`bg-transparent hover:bg-foreground/2 active:bg-foreground/5 rounded-full h-8 w-8 pointer-coarse:size-11 active:scale-95 transition-all ${
          isShuffled
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-foreground/40 hover:text-foreground'
        }`}
        onClick={toggleShuffle}
      >
        <ShuffleIcon size={16} />
      </Button>
      <Button
        size="icon"
        aria-label="Previous Track"
        disabled={!currentTrack}
        className="text-foreground/60 hover:text-foreground bg-transparent hover:bg-foreground/5 active:bg-foreground/10 rounded-full h-9 w-9 pointer-coarse:size-11 active:scale-95 transition-all"
        onClick={previousTrack}
      >
        <SkipBackIcon size={22} weight="fill" />
      </Button>
      <Button
        size="icon"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        disabled={!currentTrack}
        className="bg-foreground/15 text-foreground hover:bg-foreground/20 active:bg-foreground/25 rounded-full h-11 w-11 flex items-center justify-center active:scale-95 transition-all"
        onClick={togglePlay}
      >
        {isPlaying ? (
          <PauseIcon size={24} weight="fill" />
        ) : (
          <PlayIcon size={24} weight="fill" className="ml-0.5" />
        )}
      </Button>
      <Button
        size="icon"
        aria-label="Next Track"
        disabled={!currentTrack}
        className="text-foreground/60 hover:text-foreground bg-transparent hover:bg-foreground/5 active:bg-foreground/10 rounded-full h-9 w-9 pointer-coarse:size-11 active:scale-95 transition-all"
        onClick={nextTrack}
      >
        <SkipForwardIcon size={22} weight="fill" />
      </Button>
      <Button
        size="icon"
        aria-label={`Repeat ${repeatMode === 'one' ? 'Once' : 'Toggle'}`}
        aria-pressed={isRepeatEnabled}
        className={`bg-transparent hover:bg-foreground/2 active:bg-foreground/5 rounded-full h-8 w-8 pointer-coarse:size-11 active:scale-95 transition-all ${
          isRepeatEnabled
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-foreground/40 hover:text-foreground'
        }`}
        onClick={toggleRepeatMode}
      >
        {repeatMode === 'one' ? <RepeatOnceIcon size={16} /> : <RepeatIcon size={16} />}
      </Button>
    </div>
  );
}
