import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { SparkleIcon } from '@phosphor-icons/react';
import { StreamAudioQuality } from '@repo/contracts';
import { AUDIO_QUALITY_LABELS } from './audio-quality-labels';

const LOSSY_QUALITIES = [
  StreamAudioQuality.high,
  StreamAudioQuality.standard,
  StreamAudioQuality.low,
] as const;

/** The quality choices, shared by every menu of the player. */
export function AudioQualityOptions() {
  const { quality, setQuality, availableQualities } = usePlayerStore();

  return (
    <DropdownMenuRadioGroup
      aria-label="Audio quality"
      value={quality}
      onValueChange={(value) => setQuality(value as typeof quality)}
    >
      <DropdownMenuRadioItem value="auto">{AUDIO_QUALITY_LABELS.auto}</DropdownMenuRadioItem>
      <DropdownMenuSeparator />
      <DropdownMenuRadioItem
        value={StreamAudioQuality.lossless}
        disabled={!availableQualities.includes(StreamAudioQuality.lossless)}
        className="text-amber-700 dark:text-amber-400 focus:text-amber-700 dark:focus:text-amber-400 focus:bg-amber-500/10"
      >
        {AUDIO_QUALITY_LABELS[StreamAudioQuality.lossless]}
        <SparkleIcon size={14} weight="fill" aria-hidden />
      </DropdownMenuRadioItem>
      <DropdownMenuSeparator />
      {LOSSY_QUALITIES.map((option) => (
        <DropdownMenuRadioItem
          key={option}
          value={option}
          disabled={!availableQualities.includes(option)}
        >
          {AUDIO_QUALITY_LABELS[option]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}
