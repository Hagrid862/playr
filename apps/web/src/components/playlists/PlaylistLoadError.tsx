import { ResourceLoadError } from '@/components/app/ResourceLoadError';

export function PlaylistLoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return <ResourceLoadError resource="playlist" error={error} onRetry={onRetry} />;
}
