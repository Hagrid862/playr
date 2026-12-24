import { EmptyState } from '@/components/app/EmptyState';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-error';
import { documentTitle } from '@/lib/page-title';
import { CompassIcon, WarningIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useEffect } from 'react';

const RESOURCES = {
  album: { name: 'Album', backTo: '/app/library/albums', backLabel: 'Back to albums' },
  artist: { name: 'Artist', backTo: '/app/library/artists', backLabel: 'Back to artists' },
  genre: { name: 'Genre', backTo: '/app/library/genres', backLabel: 'Back to genres' },
  playlist: { name: 'Playlist', backTo: '/app/playlists', backLabel: 'Back to playlists' },
  song: { name: 'Song', backTo: '/app/library/songs', backLabel: 'Back to songs' },
} as const;

interface ResourceLoadErrorProps {
  resource: keyof typeof RESOURCES;
  /** A 404 reads as "not found"; anything else can be tried again. */
  error: Error;
  onRetry: () => void;
}

/** Stands in for a detail page whose album, artist, etc. could not be loaded. */
export function ResourceLoadError({ resource, error, onRetry }: ResourceLoadErrorProps) {
  const { name, backTo, backLabel } = RESOURCES[resource];
  const isMissing = error instanceof ApiError && error.status === 404;

  // The route's own tab title only names the kind of page ("Album").
  useEffect(() => {
    if (!isMissing) return;
    const previous = document.title;
    document.title = documentTitle(`${name} not found`);
    return () => {
      document.title = previous;
    };
  }, [isMissing, name]);

  return (
    <EmptyState
      icon={isMissing ? CompassIcon : WarningIcon}
      title={isMissing ? `${name} not found` : `Could not load ${resource}`}
      description={isMissing ? 'It may have been deleted.' : error.message}
      // Short phones: keeps the way back above the player
      className="min-h-0 px-6 py-8 sm:min-h-[400px] sm:p-12"
    >
      {isMissing ? null : (
        <Button type="button" className="pointer-coarse:min-h-11" onClick={onRetry}>
          Try again
        </Button>
      )}
      <Button
        asChild
        variant={isMissing ? 'default' : 'outline'}
        className="pointer-coarse:min-h-11"
      >
        <Link to={backTo}>{backLabel}</Link>
      </Button>
    </EmptyState>
  );
}
