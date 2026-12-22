import { cn } from '@/lib/utils';

/**
 * Marks the row of the track loaded in the player. The bars move while it plays and stand
 * still while it is paused; the state is also announced to screen readers.
 */
export function PlayingIndicator({
  isPlaying,
  className,
}: {
  isPlaying: boolean;
  className?: string;
}) {
  return (
    <span
      data-testid="playing-indicator"
      data-playing={isPlaying}
      className={cn('inline-flex h-3 shrink-0 items-end gap-0.5', className)}
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="h-full w-1 origin-bottom animate-playing-bar bg-primary motion-reduce:animate-none"
          style={{
            animationDelay: `${delay}ms`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />
      ))}
      <span className="sr-only">{isPlaying ? 'Now playing' : 'Paused'}</span>
    </span>
  );
}
