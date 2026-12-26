import { ApiError } from '@/lib/api-error';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ResourceLoadError } from './ResourceLoadError';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

describe('ResourceLoadError', () => {
  it.each([
    ['album', 'Album not found', 'Back to albums', '/app/library/albums'],
    ['artist', 'Artist not found', 'Back to artists', '/app/library/artists'],
    ['genre', 'Genre not found', 'Back to genres', '/app/library/genres'],
    ['playlist', 'Playlist not found', 'Back to playlists', '/app/playlists'],
    ['song', 'Song not found', 'Back to songs', '/app/library/songs'],
  ] as const)('says a missing %s is gone and leads back', (resource, title, label, href) => {
    customRender(
      <ResourceLoadError
        resource={resource}
        error={new ApiError(404, 'Not Found', {})}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
    // Asking again for something that is gone changes nothing
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('names the missing thing in the tab title and puts the old one back on leaving', () => {
    document.title = 'Album · Playr';

    const { unmount } = customRender(
      <ResourceLoadError
        resource="album"
        error={new ApiError(404, 'Not Found', {})}
        onRetry={vi.fn()}
      />,
    );

    expect(document.title).toBe('Album not found · Playr');
    unmount();
    expect(document.title).toBe('Album · Playr');
  });

  it('offers a retry after any other failure', async () => {
    const onRetry = vi.fn();
    customRender(
      <ResourceLoadError resource="album" error={new Error('Network down')} onRetry={onRetry} />,
    );

    expect(screen.getByRole('heading', { name: 'Could not load album' })).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
