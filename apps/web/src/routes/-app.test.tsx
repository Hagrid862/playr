import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { Suspense, type ComponentType, type ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth.store';
import { Route } from './app';

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
  Outlet: () => <div>Page content</div>,
  useLocation: () => false,
}));
vi.mock('@/components/app/PlaybackSync', () => ({ PlaybackSync: () => null }));
vi.mock('@/components/layout/sidebar-layout', () => ({
  SidebarLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/search/MobileSearchOverlay', () => ({ MobileSearchOverlay: () => null }));
vi.mock('@/components/app/PageHeader.tsx', () => ({ PageHeader: () => null }));
vi.mock('@/hooks/use-close-player-on-navigation', () => ({
  useClosePlayerOnNavigation: () => {},
}));
vi.mock('@/hooks/api/library/useLibrary', () => ({ useLibrary: () => {} }));
vi.mock('@/components/app/GuestOverlay', () => ({ GuestOverlay: () => <div>Guest welcome</div> }));

const AppLayout = (
  Route as unknown as { options: { component: ComponentType & { preload?: () => Promise<void> } } }
).options.component;

// The router plugin splits route components into lazy chunks.
const renderLayout = () =>
  customRender(
    <Suspense>
      <AppLayout />
    </Suspense>,
  );

describe('AppLayout', () => {
  beforeAll(async () => {
    await AppLayout.preload?.();
  }, 30_000);

  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: false });
  });

  it('shows guests the welcome card without the page behind it', async () => {
    renderLayout();

    expect(await screen.findByText('Guest welcome')).toBeInTheDocument();
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
  });

  it('shows the page to a signed-in user', async () => {
    useAuthStore.setState({ isAuthenticated: true });
    renderLayout();

    expect(await screen.findByText('Page content')).toBeInTheDocument();
    expect(screen.queryByText('Guest welcome')).not.toBeInTheDocument();
  });
});
