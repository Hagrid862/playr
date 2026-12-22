import { Spinner } from '@/components/ui/spinner';
import { summarizeAudioProcessing } from '@/lib/library/audioProcessingSummary';
import type { ZodTrack } from '@repo/contracts';
import { WarningIcon } from '@phosphor-icons/react';

/**
 * Where the audio of an album stands after its upload. Renders nothing once every file is
 * ready. The server reports no progress, so this counts tracks instead of showing a percentage.
 */
export function AudioProcessingStatus({ tracks }: { tracks: Pick<ZodTrack, 'audioFiles'>[] }) {
  const { total, ready, processing, failed } = summarizeAudioProcessing(tracks);

  if (processing === 0 && failed === 0) return null;

  const failedText = `${failed} ${failed === 1 ? 'track' : 'tracks'} couldn't be processed`;

  return (
    <div
      role="status"
      data-testid="audio-processing-status"
      className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/10 px-4 py-3"
    >
      {processing > 0 ? (
        <Spinner className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : (
        <WarningIcon className="mt-0.5 size-4 shrink-0 text-amber-500" weight="fill" aria-hidden />
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {processing > 0 ? 'Processing audio' : 'Audio processing failed'}
        </p>
        <p className="text-xs text-muted-foreground">
          {processing > 0
            ? `${ready} of ${total} tracks ready${failed > 0 ? `. ${failedText}.` : ''}`
            : `${failedText}. ${
                failed === 1
                  ? 'Delete the failed track and add the file again.'
                  : 'Delete the failed tracks and add the files again.'
              }`}
        </p>
      </div>
    </div>
  );
}
