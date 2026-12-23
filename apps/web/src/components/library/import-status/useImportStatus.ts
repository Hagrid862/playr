import type { BulkUploadProgress } from '@/hooks/api/library-tracks/requests/bulkCreateLibraryTracks';
import { getSessionSignal } from '@/lib/session-boundary';
import { getStorageQuotaExceededDetails } from '@/lib/storage-quota-error';
import { useBlocker } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/** `skipped`: chosen, but the import stopped before it was sent. */
export type CoverImportState = 'none' | 'pending' | 'uploading' | 'done' | 'failed' | 'skipped';

export interface TracksImportState {
  phase: 'none' | 'pending' | 'creating' | 'uploading' | 'done' | 'failed';
  count: number;
  /** Set only while uploading, and only when the browser can measure it. */
  percent: number | null;
}

export interface ImportStatus {
  cover: CoverImportState;
  tracks: TracksImportState;
}

export const LEAVE_DURING_IMPORT_MESSAGE =
  'An upload is still running and will continue in the background. Leave this page?';

/** Something is still to be sent, so leaving the page would lose it. */
function isInProgress(status: ImportStatus | null): boolean {
  if (!status) return false;
  const { cover, tracks } = status;
  return (
    cover === 'pending' ||
    cover === 'uploading' ||
    tracks.phase === 'pending' ||
    tracks.phase === 'creating' ||
    tracks.phase === 'uploading'
  );
}

/**
 * State of one import: the cover and the audio files move independently. While it runs,
 * closing the tab or navigating away asks for confirmation.
 */
export function useImportStatus() {
  const [status, setStatus] = useState<ImportStatus | null>(null);
  const sessionRef = useRef<AbortSignal | null>(null);
  // The ref is current as soon as a step ends, so the redirect after an import is not blocked.
  const statusRef = useRef<ImportStatus | null>(null);

  const update = useCallback((next: (prev: ImportStatus | null) => ImportStatus | null) => {
    statusRef.current = next(statusRef.current);
    setStatus(statusRef.current);
  }, []);

  // The upload outlives the page, so what follows it must not pull the user back.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const redirectIfStillHere = useCallback((redirect: () => void) => {
    if (isMountedRef.current) redirect();
  }, []);

  useBlocker({
    // Once the session that started the import is gone, there is no upload left to keep.
    shouldBlockFn: () =>
      !sessionRef.current?.aborted &&
      isInProgress(statusRef.current) &&
      !window.confirm(LEAVE_DURING_IMPORT_MESSAGE),
    enableBeforeUnload: () => isInProgress(statusRef.current),
  });

  /** Resets the status for a new import; stays empty when it sends no files at all. */
  const start = useCallback(
    ({ hasCover, trackCount }: { hasCover: boolean; trackCount: number }) => {
      sessionRef.current = getSessionSignal();
      update(() =>
        hasCover || trackCount > 0
          ? {
              cover: hasCover ? 'pending' : 'none',
              tracks: {
                phase: trackCount > 0 ? 'pending' : 'none',
                count: trackCount,
                percent: null,
              },
            }
          : null,
      );
    },
    [update],
  );

  const setCover = useCallback(
    (cover: CoverImportState) => {
      update((prev) => (prev ? { ...prev, cover } : prev));
    },
    [update],
  );

  /**
   * Runs the cover upload. A failure is reported and swallowed: the cover can be added later,
   * while submitting the form again could duplicate what has already been saved.
   */
  const sendCover = useCallback(
    async (upload: () => Promise<unknown>): Promise<boolean> => {
      setCover('uploading');
      try {
        await upload();
        setCover('done');
        return true;
      } catch (error) {
        console.error('Failed to upload album cover:', error);
        setCover('failed');
        toast.warning("The cover couldn't be uploaded. You can add it from Edit album.", {
          description: getStorageQuotaExceededDetails(error)?.message,
        });
        return false;
      }
    },
    [setCover],
  );

  const setTracks = useCallback(
    (progress: BulkUploadProgress | { phase: 'done' }) => {
      update((prev) =>
        prev
          ? {
              ...prev,
              tracks: {
                ...prev.tracks,
                phase: progress.phase,
                percent: 'percent' in progress ? progress.percent : null,
              },
            }
          : prev,
      );
    },
    [update],
  );

  /**
   * Call when the import stops on an error. An upload that was in flight is marked as failed.
   * If no track had been sent yet there is nothing left to report, so the status is cleared.
   */
  const fail = useCallback(() => {
    update((prev) => {
      const phase = prev?.tracks.phase;
      if (!prev || (phase !== 'creating' && phase !== 'uploading')) return null;
      return { ...prev, tracks: { ...prev.tracks, phase: 'failed', percent: null } };
    });
  }, [update]);

  return { status, start, setCover, sendCover, setTracks, fail, redirectIfStillHere };
}
