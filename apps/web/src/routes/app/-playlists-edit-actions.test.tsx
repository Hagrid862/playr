import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, type ComponentType } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from './playlists';

type Lazy = ComponentType & { preload?: () => Promise<void> };

const draft = vi.hoisted(() => ({
  cancel: vi.fn(),
  save: vi.fn(),
  isDirty: false,
  isSaving: false,
  loadError: null,
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => options,
  useLocation: () => ({ pathname: '/app/playlists/p1/edit' }),
  useMatch: () => ({ params: { playlistId: 'p1' } }),
  Outlet: () => null,
}));
vi.mock('@/components/playlists/playlist-edit-draft.context', () => ({
  PlaylistEditDraftProvider: ({ children }: { children: React.ReactNode }) => children,
  usePlaylistEditDraft: () => draft,
}));
vi.mock('@/hooks/usePersistentNavigation', () => ({ usePersistentNavigation: vi.fn() }));

const PlaylistsLayout = (Route as unknown as { component: Lazy }).component;

const renderLayout = () =>
  customRender(
    <Suspense>
      <PlaylistsLayout />
    </Suspense>,
  );

describe('playlist edit actions', () => {
  beforeAll(async () => {
    await PlaylistsLayout.preload?.();
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    draft.isDirty = false;
  });

  it('says why Save does nothing while nothing has changed', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(screen.getByRole('status')).toHaveTextContent('Nothing to save yet.');
    expect(draft.save).not.toHaveBeenCalled();
  });

  it('saves a changed playlist, with Cancel ahead of Save', async () => {
    const user = userEvent.setup();
    draft.isDirty = true;
    renderLayout();

    expect((await screen.findAllByRole('button')).map((button) => button.textContent)).toEqual([
      'Cancel',
      'Save',
    ]);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(draft.save).toHaveBeenCalledTimes(1);
  });
});
