import { usePlayerStore } from '@/stores/player-store/player.store';
import { useShallow } from 'zustand/react/shallow';

/** The track loaded in the player, for rows that mark it. */
export function useCurrentTrack() {
  return usePlayerStore(
    useShallow((state) => ({
      currentTrackId: state.currentTrack?.id ?? null,
      isPlaying: state.isPlaying,
      resume: state.resume,
    })),
  );
}
