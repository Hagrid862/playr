import { useLibraryAlbums } from '@/hooks/api/library-albums/useLibraryAlbums';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useLibraryPlaylists } from '@/hooks/api/library-playlists/useLibraryPlaylists';
import { useLibraryTracks } from '@/hooks/api/library-tracks/useLibraryTracks';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryOverviewStats } from './LibraryOverviewStats';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/app/LibraryStorageUsageBar', () => ({
  LibraryStorageUsageBar: () => <div data-testid="storage" />,
}));
vi.mock('@/hooks/api/library-albums/useLibraryAlbums', () => ({ useLibraryAlbums: vi.fn() }));
vi.mock('@/hooks/api/library-artists/useLibraryArtists', () => ({ useLibraryArtists: vi.fn() }));
vi.mock('@/hooks/api/library-playlists/useLibraryPlaylists', () => ({
  useLibraryPlaylists: vi.fn(),
}));
vi.mock('@/hooks/api/library-tracks/useLibraryTracks', () => ({ useLibraryTracks: vi.fn() }));

function result(data: object) {
  return { data: { data }, isError: false } as never;
}

describe('LibraryOverviewStats', () => {
  beforeEach(() => {
    vi.mocked(useLibraryTracks).mockReturnValue(result({ total: 1, items: [] }));
    vi.mocked(useLibraryAlbums).mockReturnValue(result({ total: 3, items: [] }));
    vi.mocked(useLibraryArtists).mockReturnValue(result({ total: 0, items: [] }));
    vi.mocked(useLibraryPlaylists).mockReturnValue(result({ items: [{}, {}] }));
  });

  it('counts what the library holds and links to each list', () => {
    customRender(<LibraryOverviewStats />);

    expect(screen.getByRole('link', { name: '1 song' })).toHaveAttribute(
      'href',
      '/app/library/songs',
    );
    expect(screen.getByRole('link', { name: '3 albums' })).toHaveAttribute(
      'href',
      '/app/library/albums',
    );
    expect(screen.getByRole('link', { name: '0 artists' })).toHaveAttribute(
      'href',
      '/app/library/artists',
    );
    expect(screen.getByRole('link', { name: '2 playlists' })).toHaveAttribute(
      'href',
      '/app/playlists',
    );
    expect(screen.getByTestId('storage')).toBeInTheDocument();
  });

  it('shows a dash for a count that could not be loaded', () => {
    vi.mocked(useLibraryTracks).mockReturnValue({ data: undefined, isError: true } as never);

    customRender(<LibraryOverviewStats />);

    expect(screen.getByRole('link', { name: /—\s*songs/ })).toBeInTheDocument();
  });
});
