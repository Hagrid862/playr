import { useMediaQuery } from '@/hooks/use-media-query';
import { LARGE_SCREEN_QUERY, PHONE_QUERY } from '@/lib/breakpoints';
import { useCommitSeek } from '@/hooks/use-commit-seek';
import { PlayerActions } from './player/PlayerActions';
import { PlayerControls } from './player/PlayerControls';
import { PlayerMobile } from './player/PlayerMobile';
import { PlayerTrackInfo } from './player/PlayerTrackInfo';
import { usePlayerAudio } from './player/use-player-audio';

export function AppPlayer() {
  const isMobile = useMediaQuery(PHONE_QUERY);
  const isLargeScreen = useMediaQuery(LARGE_SCREEN_QUERY);
  const commitSeek = useCommitSeek();
  const {
    audioRef,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleTrackEnd,
    handleStreamError,
    getAudioUrl,
    formatTime,
    formatTimeLeft,
    isMp3FormatFallback,
  } = usePlayerAudio();

  const handleSeek = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center bg-transparent">
      <audio
        ref={audioRef}
        src={getAudioUrl()}
        crossOrigin="anonymous"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleTrackEnd}
        onError={handleStreamError}
      />

      {!isLargeScreen ? (
        <PlayerMobile formatTime={formatTime} formatTimeLeft={formatTimeLeft} compact={isMobile} />
      ) : (
        <div className="flex w-full h-full items-center justify-center px-6 gap-2">
          {/* Island 1: Controls (Left) */}
          <PlayerControls />

          {/* Island 2: Track Info & Progress (Center) */}
          <PlayerTrackInfo
            formatTime={formatTime}
            formatTimeLeft={formatTimeLeft}
            onSeek={handleSeek}
            onSeekCommit={commitSeek}
            showMp3StreamBadge={isMp3FormatFallback}
          />

          {/* Island 3: Actions (Right) */}
          <PlayerActions />
        </div>
      )}
    </div>
  );
}
