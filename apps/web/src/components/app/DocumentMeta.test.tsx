import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { render, waitFor } from '@testing-library/react';
import { useTheme } from 'next-themes';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_COLOR } from '@/lib/theme-color';
import { DocumentMeta } from './DocumentMeta';

vi.mock('next-themes', () => ({ useTheme: vi.fn() }));

function renderAt(path: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <DocumentMeta />
        <Outlet />
      </>
    ),
    notFoundComponent: () => null,
  });
  const routeTree = rootRoute.addChildren(
    ['/auth/login', '/app/library/songs'].map((routePath) =>
      createRoute({ getParentRoute: () => rootRoute, path: routePath }),
    ),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(<RouterProvider router={router as never} />);
  return router;
}

const themeColor = () =>
  document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

describe('DocumentMeta', () => {
  beforeEach(() => {
    vi.mocked(useTheme).mockReturnValue({ resolvedTheme: 'dark' } as ReturnType<typeof useTheme>);
    document.head.innerHTML = '<meta name="theme-color" content="" />';
  });

  it('names the tab after the page and follows navigation', async () => {
    const router = renderAt('/auth/login');
    await waitFor(() => expect(document.title).toBe('Sign in · Playr'));

    await router.navigate({ to: '/app/library/songs' as never });
    await waitFor(() => expect(document.title).toBe('Songs · Playr'));
  });

  it('says so when no page matches the address', async () => {
    renderAt('/nothing-here');
    await waitFor(() => expect(document.title).toBe('Page not found · Playr'));
  });

  it.each(['light', 'dark'] as const)('paints the browser chrome for the %s theme', (theme) => {
    vi.mocked(useTheme).mockReturnValue({ resolvedTheme: theme } as ReturnType<typeof useTheme>);
    renderAt('/auth/login');
    return waitFor(() => expect(themeColor()).toBe(THEME_COLOR[theme]));
  });
});
