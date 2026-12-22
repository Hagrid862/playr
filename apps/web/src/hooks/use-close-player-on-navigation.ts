import { useBlocker, useLocation } from '@tanstack/react-router';
import { useEffect } from 'react';
import { usePlayerStore } from '@/stores/player-store/player.store';

/**
 * The full player covers the page, so "Back" closes it instead of leaving the
 * page underneath, and navigating anywhere else closes it too.
 */
export function useClosePlayerOnNavigation() {
  const { isPlayerExpanded, setPlayerExpanded } = usePlayerStore();
  const { pathname } = useLocation();

  useBlocker({
    disabled: !isPlayerExpanded,
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (action !== 'BACK') return false;
      setPlayerExpanded(false);
      return true;
    },
  });

  useEffect(() => {
    setPlayerExpanded(false);
  }, [pathname, setPlayerExpanded]);
}
