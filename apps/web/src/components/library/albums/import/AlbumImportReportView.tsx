import { ImportStatusPanel } from '@/components/library/import-status/ImportStatusPanel';
import type { ImportStatus } from '@/components/library/import-status/useImportStatus';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CircleNotchIcon, WarningIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { AlbumImportReport } from './useAlbumImport';

interface AlbumImportReportViewProps {
  report: AlbumImportReport;
  /** The latest attempt, step by step. */
  status: ImportStatus | null;
  isRetrying: boolean;
  onRetry: () => void;
}

export function AlbumImportReportView({
  report,
  status,
  isRetrying,
  onRetry,
}: AlbumImportReportViewProps) {
  const { request, progress, error, coverSaved, coverError } = report;
  const { album, tracks, cover } = request;
  const savedCount = tracks.filter((track) => progress.storedAudio[track.id]).length;

  const describe = (id: string) => {
    if (progress.storedAudio[id]) return 'Saved';
    const reason = progress.failures[id];
    const state = progress.trackIds[id] ? 'Added without audio' : 'Not added';
    return reason ? `${state}, needs retry: ${reason}` : `${state}, needs retry`;
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4" data-testid="album-import-report">
      <Alert variant="destructive">
        <WarningIcon />
        <AlertTitle>The import is not finished</AlertTitle>
        <AlertDescription>
          Album “{album.name}” is saved.
          {tracks.length > 0 && ` ${savedCount} of ${tracks.length} files are saved.`}
          {error && ` ${error}`}
        </AlertDescription>
      </Alert>

      {/* The list below says more than the panel about tracks that were not saved. */}
      {status && status.tracks.phase !== 'failed' && <ImportStatusPanel status={status} />}

      <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60">
        {tracks.map((track) => (
          <li key={track.id} className="flex flex-col gap-0.5 px-4 py-2">
            <span className="truncate text-sm font-medium">{track.title}</span>
            <span
              className={
                progress.storedAudio[track.id]
                  ? 'text-xs text-muted-foreground'
                  : 'text-xs text-destructive'
              }
            >
              {describe(track.id)}
            </span>
          </li>
        ))}
        {cover && (
          <li className="flex flex-col gap-0.5 px-4 py-2">
            <span className="text-sm font-medium">Album cover</span>
            <span
              className={coverSaved ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}
            >
              {coverSaved
                ? 'Saved'
                : coverError
                  ? `Not saved, needs retry: ${coverError}`
                  : 'Not saved, needs retry'}
            </span>
          </li>
        )}
      </ul>

      <p className="text-sm text-muted-foreground">
        Retry sends only what is missing. If you leave this page, you can add the same files to the
        album again without creating duplicates.
      </p>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button className="pointer-coarse:h-11" asChild variant="secondary">
          <Link to="/app/library/albums/$id" params={{ id: album.id }}>
            Open album
          </Link>
        </Button>
        <Button
          className="pointer-coarse:h-11"
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
        >
          {isRetrying && <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />}
          {isRetrying ? 'Retrying…' : 'Retry'}
        </Button>
      </div>
    </div>
  );
}
