import { useBlocker } from '@tanstack/react-router';
import { useCallback, useRef } from 'react';
import { QUEUE_COLUMN_QUERY } from '@/lib/breakpoints';
import { getSessionSignal } from '@/lib/session-boundary';
import { usePlayerStore } from '@/stores/player-store/player.store';

export const DISCARD_CHANGES_MESSAGE = 'Discard unsaved changes?';

/** Back closes these before it leaves the page; see useClosePlayerOnNavigation. */
function isPageCovered() {
  const { isPlayerExpanded, isQueueOpen } = usePlayerStore.getState();
  return isPlayerExpanded || (isQueueOpen && !window.matchMedia(QUEUE_COLUMN_QUERY).matches);
}

/**
 * Asks before a page with unsaved changes is left, however it is left inside the app. A
 * navigation that has already settled the question passes `ignoreBlocker`; the returned
 * function does the same for the browser's history, which cannot carry that.
 */
export function useUnsavedChangesGuard(hasChanges: () => boolean) {
  const sessionRef = useRef(getSessionSignal());
  const allowedRef = useRef(false);

  useBlocker({
    shouldBlockFn: ({ action, current, next }) => {
      // Nothing is left to keep once the account is gone.
      if (allowedRef.current || sessionRef.current.aborted) return false;
      if (current.pathname === next.pathname || !hasChanges()) return false;
      if (action === 'BACK' && isPageCovered()) return false;
      return !window.confirm(DISCARD_CHANGES_MESSAGE);
    },
    enableBeforeUnload: false,
  });

  return useCallback(() => {
    allowedRef.current = true;
  }, []);
}
