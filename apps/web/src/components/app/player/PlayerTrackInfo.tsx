import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { SEEK_KEY_STEP } from '@/hooks/use-commit-seek';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { MusicNotesIcon, SparkleIcon } from '@phosphor-icons/react';
import { StreamAudioQuality } from '@repo/contracts';
import { useRef, useState } from 'react';

interface PlayerTrackInfoProps {
  formatTime: (time: number) => string;
  formatTimeLeft: (time: number, total: number) => string;
  onSeek: (time: number) => void;
  onSeekCommit: (time: number) => void;
  /** Shown when the stream uses the MP3 format fallback (e.g. after Opus decode error). */
  showMp3StreamBadge?: boolean;
}

export function PlayerTrackInfo({
  formatTime,
  formatTimeLeft,
  onSeek,
  onSeekCommit,
  showMp3StreamBadge = false,
}: PlayerTrackInfoProps) {
  const { currentTrack, currentTime, duration, setCurrentTime, quality } = usePlayerStore();
  const [isHoveringSlider, setIsHoveringSlider] = useState(false);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const latestSeekTimeRef = useRef<number | null>(null);

  const isLossless = quality === StreamAudioQuality.lossless && !showMp3StreamBadge;

  const trackTitle = currentTrack?.title || 'No track selected';
  const trackArtist = currentTrack?.artists?.join(', ') || UNKNOWN_ARTIST_LABEL;
  const coverUrl = currentTrack?.albumArt;

  return (
    <div
      className={cn(
        'flex-1 min-w-0 max-w-[600px] border border-foreground/8 bg-surface flex items-stretch relative shadow-xl h-14',
      )}
      style={{ borderRadius: '0.5rem' }}
    >
      {/* Floating Rounded Square Artwork */}
      {/* Sized outright: WebKit gave a width taken from the height as none, under the title. */}
      <div className="p-1.5 shrink-0">
        <div className="size-[2.625rem] bg-muted rounded-md flex items-center justify-center overflow-hidden shadow-inner">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <MusicNotesIcon size={20} className="text-muted-foreground/70" />
          )}
        </div>
      </div>

      {/* Right Content Area: Stacked Rows */}
      <div className="flex-1 flex flex-col justify-center min-w-0 pr-3 pl-0 py-1.5 relative">
        {/* Top Row: Title & Artist / Time Reveal */}
        <div className="flex flex-col min-w-0 flex-1 justify-center">
          <div className="text-foreground font-semibold flex items-center gap-2 truncate text-[14px] leading-tight">
            <span className="truncate" data-testid="track-title">
              {trackTitle}
            </span>
            {isLossless && (
              <TooltipProvider>
                <Tooltip delayDuration={0}>
                  <TooltipTrigger asChild>
                    <div
                      className="shrink-0 flex items-center justify-center text-emerald-500 cursor-default"
                      aria-label="Lossless quality"
                    >
                      <SparkleIcon weight="fill" size={14} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="bg-muted text-foreground/90 border-foreground/20 text-xs font-medium"
                  >
                    Playing in Lossless Quality
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {showMp3StreamBadge && (
              <TooltipProvider>
                <Tooltip delayDuration={0}>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      size="xs"
                      className="shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-emerald-800 dark:text-emerald-400 cursor-default"
                      aria-label="MP3 stream"
                    >
                      MP3
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="bg-muted text-foreground/90 border-foreground/20 text-xs font-medium z-999"
                  >
                    Playing MP3 stream (compatibility fallback, quality might be worse)
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <div
            data-testid="track-artist"
            className={cn(
              'text-muted-foreground text-[12px] truncate font-medium transition-all duration-300',
              isHoveringSlider || isDraggingSlider
                ? 'opacity-0 translate-y-1'
                : 'opacity-100 translate-y-0',
            )}
          >
            {trackArtist}
          </div>

          {/* Hover-reveal times */}
          <div
            className={cn(
              'absolute left-0 right-3 top-[26px] flex items-center justify-between text-[11px] text-muted-foreground tabular-nums transition-all duration-300 pointer-events-none',
              isHoveringSlider || isDraggingSlider
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 -translate-y-1',
            )}
          >
            <span>{formatTime(currentTime)}</span>
            <span>{formatTimeLeft(currentTime, duration)}</span>
          </div>
        </div>

        {/* Bottom Row: Progress Slider */}
        <Slider
          data-testid="progress-slider"
          value={currentTime}
          max={duration || 100}
          showThumb={false}
          aria-label="Seek"
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          keyboardStep={SEEK_KEY_STEP}
          onKeyboardCommit={onSeekCommit}
          onFocus={() => setIsHoveringSlider(true)}
          onBlur={() => setIsHoveringSlider(false)}
          onMouseEnter={() => setIsHoveringSlider(true)}
          onMouseLeave={() => setIsHoveringSlider(false)}
          onPointerDown={() => setIsDraggingSlider(true)}
          onPointerUp={() => {
            setIsDraggingSlider(false);
            const committedTime = latestSeekTimeRef.current ?? currentTime;
            onSeekCommit(committedTime);
            latestSeekTimeRef.current = null;
          }}
          onChange={(newTime) => {
            latestSeekTimeRef.current = newTime;
            onSeek(newTime);
            setCurrentTime(newTime);
          }}
          className="mt-auto w-full"
        />
      </div>
    </div>
  );
}
