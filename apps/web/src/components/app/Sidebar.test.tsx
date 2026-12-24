import { SidebarProvider } from '@/components/ui/sidebar';
import { SHORT_RAIL_QUERY } from '@/lib/breakpoints';
import { useAuthStore } from '@/stores/auth.store';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppSidebar } from './Sidebar';

const media = vi.hoisted(() => ({ shortRail: false }));

vi.mock('@/hooks/use-media-query', () => ({
  useMediaQuery: (query: string) => query === SHORT_RAIL_QUERY && media.shortRail,
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, 'aria-label': label }: React.ComponentProps<'a'>) => (
    <a href="/" aria-label={label}>
      {children}
    </a>
  ),
  useLocation: () => ({ pathname: '/app', search: {} }),
}));
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylistPins', () => ({
  useLibraryPlaylistPins: () => ({ data: undefined }),
}));
vi.mock('@/hooks/useSignOut', () => ({
  useSignOut: () => ({ signOut: vi.fn(), isSigningOut: false }),
}));

function renderSidebar() {
  customRender(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
  );
}

describe('AppSidebar', () => {
  afterEach(() => {
    useAuthStore.setState({ isAuthenticated: false });
    media.shortRail = false;
  });

  it('names every destination of the icon rail', () => {
    renderSidebar();

    for (const name of ['Search', 'Home', 'New', 'Overview', 'Songs', 'Genres', 'All Playlists']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('keeps to the destinations of the bottom bar on a phone held sideways', () => {
    media.shortRail = true;

    renderSidebar();

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Search',
      'Home',
      'New',
      'Library',
      'All Playlists',
    ]);
  });

  it('offers to log out to a signed-in listener', () => {
    useAuthStore.setState({ isAuthenticated: true });

    renderSidebar();

    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('offers a guest nothing to log out of', () => {
    useAuthStore.setState({ isAuthenticated: false });

    renderSidebar();

    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });
});
