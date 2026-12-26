import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchQuery } from '@repo/contracts';
import { getSearch } from '@/hooks/api/search/requests/getSearch';
import { Route } from './index';

vi.mock('@/hooks/api/search/requests/getSearch', () => ({ getSearch: vi.fn() }));
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector({ isAuthenticated: false }),
}));
vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: () => ({ isPlayerExpanded: false, playTrack: vi.fn() }),
}));
vi.mock('@/stores/search-preferences.store', () => ({
  useSearchPreferencesStore: () => ({
    viewType: 'row',
    setViewType: vi.fn(),
    searchScope: 'library',
    setSearchScope: vi.fn(),
    searchHistory: [],
  }),
}));

function renderSearchPage(url: string) {
  const rootRoute = createRootRoute({ component: Outlet });
  // The same wiring that routeTree.gen.ts applies to file routes.
  const searchRoute = Route.update({
    id: '/app/search/',
    path: '/app/search/',
    getParentRoute: () => rootRoute,
  } as never);
  const history = createMemoryHistory({ initialEntries: [url] });
  const router = createRouter({ routeTree: rootRoute.addChildren([searchRoute]), history });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return { history };
}

const lastRequest = () => vi.mocked(getSearch).mock.lastCall![0] as SearchQuery;

describe('Search page result flow', () => {
  // The route component is code split, and compiling it on first use can outlast a test.
  beforeAll(async () => {
    await (Route.options.component as { preload?: () => Promise<unknown> }).preload?.();
  }, 60_000);

  beforeEach(() => {
    vi.mocked(getSearch).mockImplementation(
      async (query) =>
        ({
          success: true,
          data: {
            results: [
              { id: `p${query.page}`, name: `Result on page ${query.page}`, type: 'artist' },
            ],
            total: 45,
            page: query.page,
            pageSize: 20,
          },
        }) as never,
    );
  });

  it('pages through the results and returns to the previous page with Back', async () => {
    const user = userEvent.setup();
    const { history } = renderSearchPage('/app/search?query=abc');

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    // The desktop and mobile lists are both in the DOM.
    expect(await screen.findAllByText('Result on page 2')).not.toHaveLength(0);
    expect(lastRequest().page).toBe(2);

    history.back();
    expect(await screen.findAllByText('Result on page 1')).not.toHaveLength(0);
  });

  it('starts from the first page after a category change, and Back restores both', async () => {
    const user = userEvent.setup();
    const { history } = renderSearchPage('/app/search?query=abc&page=2');
    await screen.findByText('Page 2 of 3');

    await user.click(screen.getByTestId('category-filter-album'));
    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ page: 1, filters: { categories: ['album'] } }),
    );

    history.back();
    expect(await screen.findAllByText('Result on page 2')).not.toHaveLength(0);
    expect(screen.getByTestId('category-filter-album')).not.toHaveClass('bg-secondary');
  });

  it('starts from the first page after the order changes', async () => {
    const user = userEvent.setup();
    renderSearchPage('/app/search?query=abc&page=3');
    await screen.findByText('Page 3 of 3');

    await user.click(screen.getByRole('button', { name: /Sort (ascending|descending)/ }));

    await waitFor(() => expect(lastRequest()).toMatchObject({ page: 1, orderBy: {} }));
  });

  it('returns to the page shown before the duration filter changed', async () => {
    const user = userEvent.setup();
    const { history } = renderSearchPage('/app/search?query=abc&page=2');
    await screen.findByText('Page 2 of 3');

    await user.click(screen.getByRole('button', { name: /filters/i }));
    const slider = await screen.findByRole('slider');
    slider.focus();
    await user.keyboard('{ArrowLeft}');
    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ page: 1, filters: { track: { durationTo: 1190 } } }),
    );

    history.back();
    await waitFor(() => expect(history.location.search).toContain('page=2'));
    expect(history.location.search).not.toContain('durationTo');
  });

  it('offers one "Clear search" when nothing matches', async () => {
    vi.mocked(getSearch).mockResolvedValue({
      success: true,
      data: { results: [], total: 0, page: 1, pageSize: 20 },
    } as never);
    renderSearchPage('/app/search?query=abc');

    expect(await screen.findByTestId('search-results-empty')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Clear search' })).toHaveLength(1);
  });

  it('keeps a way back when the link points past the last page', async () => {
    vi.mocked(getSearch).mockResolvedValue({
      success: true,
      data: { results: [], total: 45, page: 9, pageSize: 20 },
    } as never);
    const user = userEvent.setup();
    const { history } = renderSearchPage('/app/search?query=abc&page=9');
    await screen.findByText('Page 9 of 3');

    await user.click(screen.getByRole('button', { name: 'Previous' }));

    await waitFor(() => expect(history.location.search).toContain('page=3'));
  });

  it.each(['/app/search', '/app/search?query=abc'])(
    'has a search field of its own on a phone (%s)',
    async (url) => {
      const matchMedia = window.matchMedia;
      window.matchMedia = vi.fn((query: string) => ({
        ...matchMedia(query),
        matches: query === '(max-width: 767px)',
      }));
      try {
        renderSearchPage(url);
        expect(await screen.findByTestId('search-input-field')).toBeVisible();
      } finally {
        window.matchMedia = matchMedia;
      }
    },
  );

  it('leaves the search field to the header on a wide screen', async () => {
    renderSearchPage('/app/search?query=abc');
    await screen.findByText('Page 1 of 3');

    expect(screen.queryByTestId('search-input-field')).not.toBeInTheDocument();
  });
});
