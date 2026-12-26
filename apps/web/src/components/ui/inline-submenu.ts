import { useMediaQuery } from '@/hooks/use-media-query';
import { PHONE_QUERY } from '@/lib/breakpoints';
import * as React from 'react';

/**
 * A phone has no room beside a menu for a submenu, so there its items open inside the parent menu.
 * `null` means the submenu opens to the side as usual.
 */
export const InlineSubmenuContext = React.createContext<{
  open: boolean;
  toggle: () => void;
} | null>(null);

export function useInlineSubmenuState() {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = React.useState(false);
  const toggle = React.useCallback(() => setOpen((value) => !value), []);
  return isPhone ? { open, toggle } : null;
}

export const INLINE_SUBMENU_CONTENT_CLASS = 'ml-3 border-l border-foreground/10 pl-1';
