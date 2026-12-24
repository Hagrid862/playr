import { useLibraryTrack } from '@/hooks/api/library-tracks/useLibraryTrack';
import type { PlaybackTrack } from '@repo/contracts';
import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerTrackLinks } from './PlayerTrackLinks';

vi.mock('@/hooks/api/library-tracks/useLibraryTrack', () => ({
  useLibraryTrack: vi.fn(),
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    ...props
  }: ComponentProps<'a'> & { to: string; params: { id: string } }) => (
    <a href={to.replace('$id', params.id)} {...props} />
  ),
}));

const track: PlaybackTrack = {
  id: 'track-1',
  trackId: 'track-1',
  title: 'Test Song',
  artists: ['Artist A', 'Artist B'],
  albumName: 'Test Album',
  albumId: 'album-1',
  albumArt: null,
  duration: 180,
  explicit: false,
};

const mockTrackDetails = (data?: unknown) =>
  vi.mocked(useLibraryTrack).mockReturnValue({ data } as ReturnType<typeof useLibraryTrack>);

describe('PlayerTrackLinks', () => {
  const onNavigate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockTrackDetails({
      data: {
        albumId: 'album-1',
        artists: [
          { id: 'a', name: 'Artist A' },
          { id: 'b', name: 'Artist B' },
        ],
      },
    });
  });

  it('links every artist and the album', () => {
    customRender(<PlayerTrackLinks track={track} onNavigate={onNavigate} />);

    expect(screen.getByRole('link', { name: 'Artist A' })).toHaveAttribute(
      'href',
      '/app/library/artists/a',
    );
    expect(screen.getByRole('link', { name: 'Artist B' })).toHaveAttribute(
      'href',
      '/app/library/artists/b',
    );
    expect(screen.getByRole('link', { name: 'Test Album' })).toHaveAttribute(
      'href',
      '/app/library/albums/album-1',
    );
  });

  it('tells the player about a followed link', () => {
    customRender(<PlayerTrackLinks track={track} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole('link', { name: 'Test Album' }));
    expect(onNavigate).toHaveBeenCalled();
  });

  it('shows plain artist names until their ids are known', () => {
    mockTrackDetails(undefined);
    customRender(<PlayerTrackLinks track={track} onNavigate={onNavigate} />);

    expect(screen.getByText('Artist A, Artist B')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('has no album link for a track without an album', () => {
    mockTrackDetails(undefined);
    customRender(
      <PlayerTrackLinks
        track={{ ...track, albumName: 'Unknown album', albumId: 'track-1' }}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the unknown artist label without a track', () => {
    mockTrackDetails(undefined);
    customRender(<PlayerTrackLinks track={null} onNavigate={onNavigate} />);

    expect(screen.getByText('Unknown artist')).toBeInTheDocument();
  });
});
