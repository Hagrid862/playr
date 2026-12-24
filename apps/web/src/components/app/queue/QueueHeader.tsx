import { Button } from '@/components/ui/button';
import { ClockCounterClockwiseIcon, XIcon } from '@phosphor-icons/react';

interface QueueHeaderProps {
  onShowHistory: () => void;
  onToggleQueue: () => void;
}

export function QueueHeader({ onShowHistory, onToggleQueue }: QueueHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5 shrink-0 h-16">
      <div className="flex items-center gap-2">
        <h2 className="heading-section text-foreground">Queue</h2>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="text-foreground/50 hover:text-foreground pointer-coarse:h-11"
          onClick={onShowHistory}
          title="Show History"
        >
          History
          <ClockCounterClockwiseIcon size={20} />
        </Button>
        <Button
          aria-label="Close queue"
          variant="ghost"
          size="icon"
          className="text-foreground/50 hover:text-foreground pointer-coarse:size-11 [@media(min-width:768px)_and_(pointer:fine)]:hidden"
          onClick={onToggleQueue}
        >
          <XIcon size={20} />
        </Button>
      </div>
    </div>
  );
}
