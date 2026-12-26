import { useBlocker, useLocation } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { HEADER_SEARCH_QUERY, QUEUE_COLUMN_QUERY } from '@/lib/breakpoints';
import { usePlayerStore } from '@/stores/player-store/player.store';

/**
 * The queue sheet, the full player and the phone search cover the page, so "Back" closes the
 * one on top instead of leaving the page underneath. Navigating anywhere else closes the
 * player too.
 */
export function useClosePlayerOnNavigation(search?: { isOpen: boolean; close: () => void }) {
  const { isPlayerExpanded, setPlayerExpanded, isQueueOpen, setQueueOpen } = usePlayerStore();
  const { pathname } = useLocation();
  const hasQueueColumn = useMediaQuery(QUEUE_COLUMN_QUERY);
  const hasHeaderSearch = useMediaQuery(HEADER_SEARCH_QUERY);
  const queueCovers = isQueueOpen && !hasQueueColumn;
  const searchCovers = Boolean(search?.isOpen) && !hasHeaderSearch;

  useBlocker({
    disabled: !queueCovers && !isPlayerExpanded && !searchCovers,
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (action !== 'BACK') return false;
      if (queueCovers) setQueueOpen(false);
      else if (isPlayerExpanded) setPlayerExpanded(false);
      else search?.close();
      return true;
    },
  });

  useEffect(() => {
    setPlayerExpanded(false);
  }, [pathname, setPlayerExpanded]);
}
