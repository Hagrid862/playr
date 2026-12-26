import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, type ComponentType } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './index';

type Lazy = ComponentType & { preload?: () => Promise<void> };

const query = vi.hoisted(() => ({
  data: undefined as { data: { items: unknown[] } } | undefined,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => options,
}));
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylists', () => ({
  useLibraryPlaylists: () => query,
}));

const Page = (Route as unknown as { component: Lazy }).component;

const renderPage = () =>
  customRender(
    <Suspense>
      <Page />
    </Suspense>,
  );

describe('playlists page', () => {
  beforeAll(async () => {
    await Page.preload?.();
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    query.data = undefined;
    query.isError = false;
  });

  it('says the list could not be loaded, not that there is none', async () => {
    query.isError = true;
    renderPage();

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Could not load playlists')).toBeInTheDocument();
    expect(screen.queryByText('No playlists yet')).not.toBeInTheDocument();
    expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps what was loaded when a refresh fails', async () => {
    query.data = { data: { items: [] } };
    query.isError = true;
    renderPage();

    expect(await screen.findByText('No playlists yet')).toBeInTheDocument();
  });
});
