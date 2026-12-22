import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import {
  CheckCircleIcon,
  CircleDashedIcon,
  MinusCircleIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { ImportStatus } from './useImportStatus';

type StepState = 'skipped' | 'waiting' | 'active' | 'done' | 'failed';

interface Step {
  id: 'cover' | 'upload' | 'processing';
  label: string;
  state: StepState;
  detail: string;
  percent?: number | null;
  /** Visible percentage; kept out of announcements, the progress bar already carries it. */
  percentText?: string;
}

function coverStep(cover: ImportStatus['cover']): Step {
  const [state, detail] = (
    {
      none: ['skipped', 'No cover selected'],
      pending: ['waiting', 'Waiting'],
      uploading: ['active', 'Uploading…'],
      done: ['done', 'Uploaded'],
      failed: ['failed', 'Upload failed'],
      skipped: ['skipped', 'Not sent'],
    } as const
  )[cover];
  return { id: 'cover', label: 'Cover', state, detail };
}

function uploadStep({ phase, count, percent }: ImportStatus['tracks']): Step {
  const files = `${count} file${count === 1 ? '' : 's'}`;
  const step = { id: 'upload', label: 'Track upload' } as const;
  switch (phase) {
    case 'none':
      return { ...step, state: 'skipped', detail: 'No audio files' };
    case 'pending':
      return { ...step, state: 'waiting', detail: `${files} waiting` };
    case 'creating':
      return { ...step, state: 'active', detail: 'Creating tracks…' };
    case 'uploading':
      return {
        ...step,
        state: 'active',
        detail:
          percent !== null && percent >= 100
            ? `${files} sent, waiting for the server…`
            : `Uploading ${files}…`,
        percent,
        percentText: percent !== null && percent < 100 ? ` ${percent}%` : undefined,
      };
    case 'done':
      return { ...step, state: 'done', detail: `${files} uploaded` };
    case 'failed':
      return { ...step, state: 'failed', detail: 'Upload failed' };
  }
}

/** Processing happens on the server after the upload, so it has no measurement here. */
function processingStep({ phase }: ImportStatus['tracks']): Step {
  const step = { id: 'processing', label: 'Audio processing' } as const;
  switch (phase) {
    case 'none':
      return { ...step, state: 'skipped', detail: 'Nothing to process' };
    case 'done':
      return { ...step, state: 'active', detail: 'Queued on the server' };
    case 'failed':
      return { ...step, state: 'skipped', detail: 'Not started' };
    default:
      return { ...step, state: 'waiting', detail: 'Starts after the upload' };
  }
}

function StepIcon({ state }: { state: StepState }) {
  const className = 'size-4 shrink-0';
  if (state === 'active') return <Spinner className={cn(className, 'text-primary')} aria-hidden />;
  if (state === 'done') {
    return <CheckCircleIcon className={cn(className, 'text-primary')} weight="fill" aria-hidden />;
  }
  if (state === 'failed') {
    return <WarningIcon className={cn(className, 'text-destructive')} weight="fill" aria-hidden />;
  }
  const Icon = state === 'skipped' ? MinusCircleIcon : CircleDashedIcon;
  return <Icon className={cn(className, 'text-muted-foreground')} aria-hidden />;
}

/** Shows the cover, the upload and the audio processing of an import separately. */
export function ImportStatusPanel({
  status,
  className,
}: {
  status: ImportStatus;
  className?: string;
}) {
  const steps = [coverStep(status.cover), uploadStep(status.tracks), processingStep(status.tracks)];

  return (
    <ul
      aria-label="Import status"
      className={cn(
        'grid gap-3 rounded-xl border border-border/60 bg-muted/10 p-4 sm:grid-cols-3',
        className,
      )}
    >
      {steps.map((step) => (
        <li
          key={step.id}
          data-testid={`import-step-${step.id}`}
          data-state={step.state}
          className="flex min-w-0 items-start gap-2"
        >
          <span className="mt-0.5">
            <StepIcon state={step.state} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{step.label}</p>
            <p
              aria-live="polite"
              className={cn(
                'text-xs',
                step.state === 'failed' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {step.detail}
              {step.percentText ? <span aria-hidden="true">{step.percentText}</span> : null}
            </p>
            {typeof step.percent === 'number' ? (
              <Progress
                value={step.percent}
                aria-label={`${step.label} progress`}
                className="mt-2 h-1.5"
              />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
