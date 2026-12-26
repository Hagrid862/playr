import { pageTitle } from '@/lib/page-title';
import { THEME_COLOR } from '@/lib/theme-color';
import { useRouterState } from '@tanstack/react-router';
import { useTheme } from 'next-themes';
import { useEffect } from 'react';

/** Keeps the tab title and the browser chrome colour in step with the page and the theme. */
export function DocumentMeta() {
  const routeId = useRouterState({
    select: ({ matches }) =>
      matches.some((match) => match._notFound || match.status === 'notFound')
        ? undefined
        : matches.at(-1)?.routeId,
  });
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    document.title = pageTitle(routeId);
  }, [routeId]);

  useEffect(() => {
    if (!resolvedTheme) return;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLOR[resolvedTheme === 'dark' ? 'dark' : 'light']);
  }, [resolvedTheme]);

  return null;
}
