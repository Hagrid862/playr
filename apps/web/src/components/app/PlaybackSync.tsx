import { connectPlaybackSync, disconnectPlaybackSync } from '@/lib/playback/sync/playback-sync';
import { useAuthStore } from '@/stores/auth.store';
import { useEffect } from 'react';

/**
 * Keeps Socket.IO playback in sync while the user is authenticated.
 * Renders nothing; mount once under the authenticated app layout.
 */
export function PlaybackSync() {
  // Not the token itself: reconnecting on each rotation would pause playback, because the server
  // releases the active device when it disconnects.
  const hasAccessToken = useAuthStore((s) => s.accessToken !== null);
  const sessionVersion = useAuthStore((s) => s.sessionVersion);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  useEffect(() => {
    if (!hasHydrated || !hasAccessToken) {
      disconnectPlaybackSync();
      return;
    }

    connectPlaybackSync();
    return () => disconnectPlaybackSync();
  }, [hasHydrated, hasAccessToken, sessionVersion]);

  return null;
}
