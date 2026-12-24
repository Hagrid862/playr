import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { Suspense } from 'react';
import { toast } from 'sonner';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { Route } from './create';

const { createPlaylist } = vi.hoisted(() => ({ createPlaylist: vi.fn() }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => options,
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylistMutations', () => ({
  useCreateLibraryPlaylist: () => ({ mutateAsync: createPlaylist, isPending: false }),
  useUploadLibraryPlaylistCover: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const Page = (Route as unknown as { component: ComponentType }).component;

async function submit(name: string) {
  const user = userEvent.setup();
  customRender(
    <Suspense>
      <Page />
    </Suspense>,
  );
  const field = await screen.findByLabelText('Name');
  if (name) await user.type(field, name);
  await user.click(screen.getByRole('button', { name: 'Create playlist' }));
  return { user, field };
}

describe('new playlist page', () => {
  // The route component is code split, and compiling it on first use can outlast a test.
  beforeAll(async () => {
    await (Page as { preload?: () => Promise<unknown> }).preload?.();
  }, 60_000);

  beforeEach(() => vi.clearAllMocks());

  it('marks the name field instead of showing a toast when it is empty', async () => {
    const { user, field } = await submit('');

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a playlist name');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(toast.error).not.toHaveBeenCalled();
    expect(createPlaylist).not.toHaveBeenCalled();

    await user.type(field, 'R');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers the way back beside the submit button', async () => {
    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );

    expect(await screen.findByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/app/playlists',
    );
  });

  it('puts a taken name on the field', async () => {
    createPlaylist.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { message: 'This playlist name is already taken' }),
    );
    await submit('Road Trip');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This playlist name is already taken',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });
});
