import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { WaveformIcon } from '@phosphor-icons/react';
import { AUDIO_QUALITY_LABELS } from './audio-quality-labels';
import { AudioQualityOptions } from './AudioQualityOptions';

/** Quality choice of the full player, which is the only player below the desktop width. */
export function PlayerQualityMenu() {
  const { quality } = usePlayerStore();
  const label = AUDIO_QUALITY_LABELS[quality];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={`Audio quality: ${label}`}
          className="h-10 pointer-coarse:h-11 gap-1.5 rounded-full px-3 text-xs font-medium text-foreground/70 hover:text-foreground"
        >
          <WaveformIcon size={18} aria-hidden />
          {label}
        </Button>
      </DropdownMenuTrigger>
      {/* Above the full player, which sits over the default menu layer */}
      <DropdownMenuContent
        side="bottom"
        align="end"
        className="z-[70] w-48 bg-surface border-foreground/10 text-foreground"
      >
        <DropdownMenuLabel aria-hidden>Audio quality</DropdownMenuLabel>
        <AudioQualityOptions />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
