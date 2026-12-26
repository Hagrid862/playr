import { customRender } from '@repo/testing/web';
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Route } from './__root';

type Lazy = ComponentType & { preload?: () => Promise<void> };

vi.mock('@tanstack/react-devtools', () => ({ TanStackDevtools: () => null }));
vi.mock('@/components/app/DocumentMeta', () => ({ DocumentMeta: () => null }));

const RootComponent = Route.options.component as Lazy;

describe('scroll position between pages', () => {
  beforeAll(async () => {
    window.scrollTo = vi.fn();
    await RootComponent.preload?.();
  }, 30_000);

  it('opens a new page at the top and returns to the old offset on Back', async () => {
    const root = createRootRoute({ component: RootComponent as never });
    // Stays mounted from page to page, as the scroll container of SidebarLayout does.
    const layout = createRoute({
      getParentRoute: () => root,
      id: 'layout',
      component: () => (
        <div className="overflow-y-auto" data-testid="scroller">
          <Outlet />
        </div>
      ),
    });
    const page = (path: string) =>
      createRoute({ getParentRoute: () => layout, path, component: () => <p>page {path}</p> });
    const router = createRouter({
      routeTree: root.addChildren([layout.addChildren([page('list'), page('detail')])]),
      history: createMemoryHistory({ initialEntries: ['/list'] }),
      scrollRestoration: true,
    });

    customRender(<RouterProvider router={router} />);
    await screen.findByText('page list');

    // jsdom lays nothing out, so the offset is kept here.
    const scroller = screen.getByTestId('scroller');
    let offset = 0;
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => offset,
      set: (value: number) => {
        offset = value;
        fireEvent.scroll(scroller);
      },
    });
    act(() => {
      scroller.scrollTop = 600;
    });

    await act(() => router.navigate({ to: '/detail' as never }));
    await screen.findByText('page detail');
    await waitFor(() => expect(offset).toBe(0));

    act(() => router.history.back());
    await screen.findByText('page list');
    await waitFor(() => expect(offset).toBe(600));
  });
});
