import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { SEEK_KEY_STEP, useCommitSeek } from '@/hooks/use-commit-seek';
import { emitFavoriteStateSync } from '@/lib/playback/sync/playback-sync';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { isLocalActiveDevice } from '@/stores/player-store/player-store.utils';
import {
  CaretDownIcon,
  MusicNotesIcon,
  PauseIcon,
  PlayIcon,
  QueueIcon,
  QuotesIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SpeakerHighIcon,
  StarIcon,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { PlayerBackdrop } from './PlayerBackdrop';
import { PlayerQualityMenu } from './PlayerQualityMenu';
import { PlayerTrackDetails } from './PlayerTrackDetails';
import { PlayerTrackLinks } from './PlayerTrackLinks';
import { useCanSetVolume } from './use-can-set-volume';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { featureFlags } from '@/lib/feature-flags';
import { formatDuration, formatTimeLeft } from '@/lib/format-time';

export function PlayerFullPage() {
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
    volume,
    setVolume,
    isPlayerExpanded,
    setPlayerExpanded,
    isQueueOpen,
    sidebarView,
    setQueueOpen,
    setSidebarView,
    activeDeviceId,
    localPlaybackDeviceId,
  } = usePlayerStore();

  const commitSeek = useCommitSeek();
  const canSetVolume = useCanSetVolume();
  // Volume is shared playback state: a device that cannot set its own can still set another's.
  const showVolume =
    canSetVolume ||
    (!!activeDeviceId && !isLocalActiveDevice(activeDeviceId, localPlaybackDeviceId));
  const closePlayer = useCallback(() => setPlayerExpanded(false), [setPlayerExpanded]);
  const latestSeekTimeRef = useRef<number | null>(null);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);

  const reducedMotion = useReducedMotion() ?? false;
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Move focus into the player and give it back to whatever opened it
  useEffect(() => {
    if (!isPlayerExpanded) return;
    const opener = document.activeElement;
    // The panel is still below the screen while it slides in: focusing must not scroll to it
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isPlayerExpanded]);

  // Escape closes the player, unless something on top of it (queue, menu) took the key
  useEffect(() => {
    if (!isPlayerExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setPlayerExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlayerExpanded, setPlayerExpanded]);

  const trackTitle = currentTrack?.title || 'No track selected';
  const coverUrl = currentTrack?.albumArt;
  const isFavorited = playbackFavorited === 'favorited';
  const isRepeatEnabled = repeatMode !== 'off';

  const handleFavorite = useCallback(async () => {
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
  }, [currentTrack, playbackFavorited, playbackVersion]);

  // Lock body scroll when expanded
  useEffect(() => {
    if (isPlayerExpanded) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isPlayerExpanded]);

  return (
    <AnimatePresence>
      {isPlayerExpanded && (
        <motion.div
          role="dialog"
          aria-label="Full player"
          className="absolute inset-0 z-[60] bg-background overflow-hidden"
          initial={{ y: '100%', borderTopLeftRadius: '1rem', borderTopRightRadius: '1rem' }}
          animate={{
            y: 0,
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
          }}
          exit={{ y: '100%', borderTopLeftRadius: '1rem', borderTopRightRadius: '1rem' }}
          transition={{
            type: 'tween',
            duration: reducedMotion ? 0 : 0.35,
            ease: [0.32, 0.72, 0, 1],
          }}
        >
          <PlayerBackdrop coverUrl={coverUrl} reducedMotion={reducedMotion} />

          <div className="relative mx-auto flex h-full w-full max-w-lg flex-col overflow-y-auto short:max-w-3xl">
            {/* Header: Close button */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center px-4 pt-4 pb-2 pointer-coarse:pt-2 pointer-coarse:pb-0 short:pt-2 short:pb-0 shrink-0">
              <Button
                size="icon"
                variant="ghost"
                ref={closeButtonRef}
                aria-label="Close player"
                className="justify-self-start text-foreground/70 hover:text-foreground h-10 w-10 pointer-coarse:size-11 rounded-full"
                onClick={() => setPlayerExpanded(false)}
              >
                <CaretDownIcon size={24} weight="bold" />
              </Button>
              <span className="text-foreground/70 text-xs font-medium">Now Playing</span>
              <div className="justify-self-end">
                <PlayerQualityMenu />
              </div>
            </div>

            {/* One column; short landscape screens put the cover beside the controls */}
            <div className="flex min-h-0 flex-1 flex-col short:flex-row">
              {/* Album art: takes whatever height the controls leave, and shrinks with it */}
              <div className="flex min-h-28 flex-1 items-center justify-center px-8 py-2 [container-type:size] [@media(max-height:600px)_and_(orientation:portrait)]:min-h-22 short:min-h-0 short:w-2/5 short:flex-none short:self-stretch short:px-6">
                <div className="w-[min(100cqw,100cqh,340px)] aspect-square bg-surface rounded-xl flex items-center justify-center overflow-hidden shadow-2xl shadow-black/60 border border-foreground/5">
                  {coverUrl ? (
                    <img src={coverUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <MusicNotesIcon className="size-1/4 text-muted-foreground/50" />
                  )}
                </div>
              </div>

              <div className="flex min-h-0 min-w-0 shrink flex-col short:flex-1 short:justify-center">
                {/* Track Info & Progress */}
                <div className="flex min-h-0 shrink flex-col gap-5 [@media(max-height:600px)_and_(orientation:portrait)]:gap-3 short:gap-2 px-8 mt-2 short:mt-0">
                  {/* Title & Artist */}
                  <PlayerTrackDetails trackId={currentTrack?.trackId}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <h1 className="text-foreground font-bold leading-tight wrap-anywhere text-[clamp(1.25rem,4vw,1.5rem)]">
                          {trackTitle}
                        </h1>
                        <PlayerTrackLinks track={currentTrack} onNavigate={closePlayer} />
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Favorite"
                        aria-pressed={isFavorited}
                        disabled={!currentTrack || playbackVersion === 0}
                        className={cn(
                          'shrink-0 rounded-full h-[clamp(2.5rem,5vw,3rem)] w-[clamp(2.5rem,5vw,3rem)] pointer-coarse:min-h-11 pointer-coarse:min-w-11',
                          isFavorited
                            ? 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-300'
                            : 'text-foreground/70 hover:text-foreground',
                        )}
                        onClick={handleFavorite}
                      >
                        <StarIcon
                          className="w-[clamp(22px,5vw,28px)] h-[clamp(22px,5vw,28px)]"
                          weight={isFavorited ? 'fill' : 'regular'}
                        />
                      </Button>
                    </div>
                  </PlayerTrackDetails>

                  {/* Progress Slider */}
                  <div className="flex shrink-0 flex-col gap-2.5">
                    <Slider
                      data-testid="progress-slider"
                      value={currentTime}
                      max={duration || 100}
                      showThumb={isDraggingSlider}
                      aria-label="Seek"
                      aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}
                      keyboardStep={SEEK_KEY_STEP}
                      onKeyboardCommit={commitSeek}
                      onPointerDown={() => setIsDraggingSlider(true)}
                      onPointerUp={() => {
                        setIsDraggingSlider(false);
                        const committedTime = latestSeekTimeRef.current ?? currentTime;
                        commitSeek(committedTime);
                        latestSeekTimeRef.current = null;
                      }}
                      onChange={(newTime) => {
                        latestSeekTimeRef.current = newTime;
                        setCurrentTime(newTime);
                      }}
                      className="w-full"
                    />
                    <div className="flex items-center justify-between text-foreground/70 tabular-nums font-medium text-[clamp(0.75rem,2vw,0.875rem)]">
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatTimeLeft(currentTime, duration)}</span>
                    </div>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex items-center justify-center gap-[clamp(0.5rem,4vw,2rem)] px-4 py-4 [@media(max-height:600px)_and_(orientation:portrait)]:py-1.5 short:py-0 shrink-0">
                  <Button
                    size="icon"
                    aria-label="Toggle Shuffle"
                    aria-pressed={isShuffled}
                    className={cn(
                      'rounded-full bg-transparent active:scale-95 transition-transform h-[clamp(2.5rem,5vw,3rem)] w-[clamp(2.5rem,5vw,3rem)] pointer-coarse:min-h-11 pointer-coarse:min-w-11',
                      isShuffled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-foreground/70 hover:text-foreground',
                    )}
                    onClick={toggleShuffle}
                  >
                    <ShuffleIcon className="w-[clamp(20px,5vw,24px)] h-[clamp(20px,5vw,24px)]" />
                  </Button>

                  <Button
                    size="icon"
                    aria-label="Previous Track"
                    disabled={!currentTrack}
                    className="rounded-full bg-foreground/5 hover:bg-foreground/10 text-foreground active:scale-95 transition-all h-[clamp(3rem,7vw,3.5rem)] w-[clamp(3rem,7vw,3.5rem)]"
                    onClick={previousTrack}
                  >
                    <SkipBackIcon
                      className="w-[clamp(24px,6vw,30px)] h-[clamp(24px,6vw,30px)]"
                      weight="fill"
                    />
                  </Button>

                  <Button
                    size="icon"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    disabled={!currentTrack}
                    className="rounded-full bg-foreground text-background hover:bg-foreground/90 active:scale-95 transition-all shadow-xl shadow-black/40 h-[clamp(4rem,10vw,5rem)] w-[clamp(4rem,10vw,5rem)] short:h-16 short:w-16"
                    onClick={togglePlay}
                  >
                    {isPlaying ? (
                      <PauseIcon
                        className="w-[clamp(30px,8vw,38px)] h-[clamp(30px,8vw,38px)]"
                        weight="fill"
                      />
                    ) : (
                      <PlayIcon
                        className="w-[clamp(30px,8vw,38px)] h-[clamp(30px,8vw,38px)] ml-[clamp(0.25rem,0.3vw,0.375rem)]"
                        weight="fill"
                      />
                    )}
                  </Button>

                  <Button
                    size="icon"
                    aria-label="Next Track"
                    disabled={!currentTrack}
                    className="rounded-full bg-foreground/5 hover:bg-foreground/10 text-foreground active:scale-95 transition-all h-[clamp(3rem,7vw,3.5rem)] w-[clamp(3rem,7vw,3.5rem)]"
                    onClick={nextTrack}
                  >
                    <SkipForwardIcon
                      className="w-[clamp(24px,6vw,30px)] h-[clamp(24px,6vw,30px)]"
                      weight="fill"
                    />
                  </Button>

                  <Button
                    size="icon"
                    aria-label={repeatMode === 'one' ? 'Repeat Once' : 'Toggle Repeat'}
                    aria-pressed={isRepeatEnabled}
                    className={cn(
                      'rounded-full bg-transparent active:scale-95 transition-transform h-[clamp(2.5rem,5vw,3rem)] w-[clamp(2.5rem,5vw,3rem)] pointer-coarse:min-h-11 pointer-coarse:min-w-11',
                      isRepeatEnabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-foreground/70 hover:text-foreground',
                    )}
                    onClick={toggleRepeatMode}
                  >
                    {repeatMode === 'one' ? (
                      <RepeatOnceIcon className="w-[clamp(20px,5vw,24px)] h-[clamp(20px,5vw,24px)]" />
                    ) : (
                      <RepeatIcon className="w-[clamp(20px,5vw,24px)] h-[clamp(20px,5vw,24px)]" />
                    )}
                  </Button>
                </div>

                {/* Short landscape screens put the drawer buttons and the volume on one row */}
                <div className="flex shrink-0 flex-col short:flex-row short:items-center short:justify-center short:gap-4 short:px-8 short:pb-2">
                  {/* Lyrics & Queue Buttons */}
                  <div className="flex items-center justify-center gap-3 px-6 pb-4 [@media(max-height:600px)_and_(orientation:portrait)]:pb-2 short:px-0 short:pb-0 shrink-0">
                    {featureFlags.lyrics && (
                      <Button
                        variant="ghost"
                        aria-label="Lyrics"
                        className={cn(
                          'flex items-center gap-2 rounded-full px-5 py-2.5 pointer-coarse:h-11 text-sm font-medium border border-foreground/10 bg-foreground/5 backdrop-blur-sm transition-all active:scale-95',
                          isQueueOpen && sidebarView === 'lyrics'
                            ? 'text-foreground bg-foreground/15 border-foreground/20'
                            : 'text-foreground/60 hover:text-foreground hover:bg-foreground/10',
                        )}
                        onClick={() => {
                          if (isQueueOpen && sidebarView === 'lyrics') {
                            setQueueOpen(false);
                          } else {
                            setSidebarView('lyrics');
                            setQueueOpen(true);
                          }
                        }}
                      >
                        <QuotesIcon size={18} />
                        Lyrics
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      aria-label="Queue"
                      className={cn(
                        'flex items-center gap-2 rounded-full px-5 py-2.5 pointer-coarse:h-11 text-sm font-medium border border-foreground/10 bg-foreground/5 backdrop-blur-sm transition-all active:scale-95',
                        isQueueOpen && sidebarView === 'queue'
                          ? 'text-foreground bg-foreground/15 border-foreground/20'
                          : 'text-foreground/60 hover:text-foreground hover:bg-foreground/10',
                      )}
                      onClick={() => {
                        if (isQueueOpen && sidebarView === 'queue') {
                          setQueueOpen(false);
                        } else {
                          setSidebarView('queue');
                          setQueueOpen(true);
                        }
                      }}
                    >
                      <QueueIcon size={18} />
                      Queue
                    </Button>
                  </div>

                  {/* Volume; hidden where only the hardware buttons can change what is playing */}
                  {showVolume && (
                    <div className="flex items-center gap-[clamp(0.75rem,2vw,1rem)] px-8 pb-4 [@media(max-height:600px)_and_(orientation:portrait)]:pb-3.5 short:min-w-0 short:flex-1 short:px-0 short:pb-0 shrink-0">
                      <SpeakerHighIcon className="text-foreground/70 shrink-0 w-[clamp(18px,4vw,22px)] h-[clamp(18px,4vw,22px)]" />
                      <Slider
                        value={volume * 100}
                        min={0}
                        max={100}
                        aria-label="Volume"
                        keyboardStep={5}
                        onChange={(val) => setVolume(val / 100)}
                        className="flex-1"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
