import { useLibraryArtist } from '@/hooks/api/library-artists/useLibraryArtist';
import { ApiError } from '@/lib/api-error';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { Suspense } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Route } from './edit';

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ id: 'brak' }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock('@/hooks/api/library-artists/useLibraryArtist', () => ({ useLibraryArtist: vi.fn() }));
vi.mock('@/hooks/api/library-artists/useUpdateLibraryArtist', () => ({
  useUpdateLibraryArtist: () => ({ mutateAsync: vi.fn(), isPending: false, error: null }),
}));
vi.mock('@/hooks/api/library-artists/useUploadLibraryArtistAvatar', () => ({
  useUploadLibraryArtistAvatar: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/api/library-artists/useUploadLibraryArtistBanner', () => ({
  useUploadLibraryArtistBanner: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const Page = (Route as unknown as { component: ComponentType & { preload?: () => Promise<void> } })
  .component;

describe('artist edit page', () => {
  beforeAll(async () => {
    await Page.preload?.();
  }, 30_000);

  it('says that the artist does not exist and offers the way back', async () => {
    vi.mocked(useLibraryArtist).mockReturnValue({
      data: undefined,
      error: new ApiError(404, 'Not Found', null),
    } as never);

    customRender(
      <Suspense>
        <Page />
      </Suspense>,
    );

    expect(await screen.findByRole('heading', { name: 'Artist not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to artists' })).toHaveAttribute(
      'href',
      '/app/library/artists',
    );
  });
});
