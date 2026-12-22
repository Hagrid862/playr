import type { BulkUploadProgress } from '@/hooks/api/library-tracks/requests/bulkCreateLibraryTracks';
import { useCallback, useState } from 'react';

export type CoverImportState = 'none' | 'pending' | 'uploading' | 'done' | 'failed';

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

/** State of one import: the cover and the audio files move independently. */
export function useImportStatus() {
  const [status, setStatus] = useState<ImportStatus | null>(null);

  /** Resets the status for a new import; stays empty when it sends no files at all. */
  const start = useCallback(
    ({ hasCover, trackCount }: { hasCover: boolean; trackCount: number }) => {
      if (!hasCover && trackCount === 0) {
        setStatus(null);
        return;
      }
      setStatus({
        cover: hasCover ? 'pending' : 'none',
        tracks: { phase: trackCount > 0 ? 'pending' : 'none', count: trackCount, percent: null },
      });
    },
    [],
  );

  const setCover = useCallback((cover: CoverImportState) => {
    setStatus((prev) => (prev ? { ...prev, cover } : prev));
  }, []);

  const setTracks = useCallback((progress: BulkUploadProgress | { phase: 'done' }) => {
    setStatus((prev) =>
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
  }, []);

  /**
   * Marks whatever was in flight as failed; finished and untouched steps keep their state.
   * An import that stopped before sending any file has nothing to report.
   */
  const fail = useCallback(() => {
    setStatus((prev) => {
      if (!prev) return prev;
      const inFlight = prev.tracks.phase === 'creating' || prev.tracks.phase === 'uploading';
      const coverInFlight = prev.cover === 'uploading';
      if (!inFlight && !coverInFlight && prev.cover !== 'failed') return null;
      return {
        cover: coverInFlight ? 'failed' : prev.cover,
        tracks: inFlight ? { ...prev.tracks, phase: 'failed', percent: null } : prev.tracks,
      };
    });
  }, []);

  return { status, start, setCover, setTracks, fail };
}
