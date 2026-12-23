import { EmptyState } from '@/components/app/EmptyState';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-error';
import { WarningIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';

export function PlaylistLoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const isMissing = error instanceof ApiError && error.status === 404;
  return (
    <EmptyState
      icon={WarningIcon}
      title={isMissing ? 'Playlist not found' : 'Could not load playlist'}
      description={isMissing ? 'It may have been deleted.' : error.message}
    >
      <Button type="button" onClick={onRetry}>
        Try again
      </Button>
      <Button asChild variant="outline">
        <Link to="/app/playlists">Back to playlists</Link>
      </Button>
    </EmptyState>
  );
}
