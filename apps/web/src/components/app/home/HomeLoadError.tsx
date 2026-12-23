import { Button } from '@/components/ui/button';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { HomeStatePanel } from './HomeStatePanel';

/** Shown when nothing on Home could be fetched. */
export function HomeLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <HomeStatePanel
      role="alert"
      icon={<WarningCircleIcon className="size-10 text-destructive" weight="duotone" />}
      title="Couldn't load your library"
      description="Something went wrong while fetching your music. Check your connection and try again."
    >
      <Button size="lg" className="min-h-11" onClick={onRetry}>
        Try again
      </Button>
    </HomeStatePanel>
  );
}
