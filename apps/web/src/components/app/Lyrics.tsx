import { Button } from '@/components/ui/button';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { XIcon } from '@phosphor-icons/react';

export function Lyrics() {
  const { toggleQueue, currentTrack } = usePlayerStore();

  return (
    <div className="flex flex-col h-full bg-surface border-l border-foreground/5 w-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5 shrink-0 h-16">
        <h2 className="heading-section text-foreground">Lyrics</h2>
        <Button
          aria-label="Close lyrics"
          variant="ghost"
          size="icon"
          className="text-foreground/50 hover:text-foreground pointer-coarse:size-11 [@media(min-width:768px)_and_(pointer:fine)]:hidden"
          onClick={toggleQueue}
        >
          <XIcon size={20} />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center">
        {currentTrack ? (
          <div className="text-center space-y-4">
            <h3 className="heading-section text-foreground">{currentTrack.title}</h3>
            <p className="text-foreground/50">Lyrics not available yet.</p>
          </div>
        ) : (
          <div className="text-foreground/30 italic">No track playing</div>
        )}
      </div>
    </div>
  );
}
