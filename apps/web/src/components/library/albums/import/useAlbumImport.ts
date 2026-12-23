import { useImportStatus } from '@/components/library/import-status/useImportStatus';
import { useCreateLibraryGenre } from '@/hooks/api/library-genres/useCreateLibraryGenre';
import { useUploadLibraryAlbumCover } from '@/hooks/api/library-albums/useUploadLibraryAlbumCover';
import {
  createImportProgress,
  type ImportProgress,
} from '@/hooks/api/library-tracks/requests/bulkCreateLibraryTracks';
import { useBulkCreateLibraryTracks } from '@/hooks/api/library-tracks/useBulkCreateLibraryTracks';
import { getSessionSignal } from '@/lib/session-boundary';
import { getStorageQuotaErrorToastMessage } from '@/lib/storage-quota-error';
import type { BulkTrackItem } from '@/lib/types/library';
import type { ZodAlbumInfer } from '@repo/contracts';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

export interface AlbumImportRequest {
  album: ZodAlbumInfer;
  tracks: BulkTrackItem[];
  cover: File | null;
  artistIds?: string[];
  pendingGenres?: { id: string; name: string }[];
}

/** An attempt that did not save everything. */
export interface AlbumImportReport {
  request: AlbumImportRequest;
  progress: ImportProgress;
  /** Why the tracks could not be created. */
  error: string | null;
  coverSaved: boolean;
  coverError: string | null;
}

/** The first thing that went wrong, for a toast. */
export const getAlbumImportMessage = (report: AlbumImportReport) =>
  report.error ?? Object.values(report.progress.failures)[0] ?? report.coverError ?? '';

/**
 * Saves tracks and then the cover into an existing album. It remembers what the server holds,
 * so running it again sends only what is missing.
 */
export function useAlbumImport() {
  const { mutateAsync: bulkCreateTracks, isPending: isUploadingTracks } =
    useBulkCreateLibraryTracks();
  const { mutateAsync: uploadCover, isPending: isUploadingCover } = useUploadLibraryAlbumCover();
  const { mutateAsync: createLibraryGenre } = useCreateLibraryGenre();

  const progressRef = useRef(createImportProgress());
  const coverSavedRef = useRef(false);
  const [report, setReport] = useState<AlbumImportReport | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const { status, start, setCover, setTracks, fail, redirectIfStillHere } = useImportStatus();

  /** Resolves to `null` when everything is saved. */
  const run = async (request: AlbumImportRequest): Promise<AlbumImportReport | null> => {
    const { album, tracks, cover, artistIds, pendingGenres } = request;
    const progress = progressRef.current;
    let error: string | null = null;
    let coverError: string | null = null;
    const session = getSessionSignal();
    setIsImporting(true);
    start({ hasCover: Boolean(cover), trackCount: tracks.length });
    if (coverSavedRef.current) setCover('done');

    try {
      if (tracks.length > 0) {
        await bulkCreateTracks({
          album,
          tracks,
          artistIds,
          pendingGenres,
          createLibraryGenre,
          progress,
          onProgress: setTracks,
        });
      }
    } catch (cause) {
      console.error(cause);
      error = getStorageQuotaErrorToastMessage(cause, 'Failed to create tracks');
    }

    if (tracks.length > 0) {
      if (error || Object.keys(progress.failures).length > 0) fail();
      else setTracks({ phase: 'done' });
    }

    // The cover goes last, so an import that saved no tracks leaves the album as it was.
    const everyTrackRefused =
      Object.keys(progress.failures).length > 0 && Object.keys(progress.trackIds).length === 0;
    if (!error && !everyTrackRefused && cover && !coverSavedRef.current && !session.aborted) {
      setCover('uploading');
      try {
        await uploadCover({ id: album.id, file: cover });
        coverSavedRef.current = true;
        setCover('done');
      } catch (cause) {
        console.error(cause);
        setCover('failed');
        coverError = getStorageQuotaErrorToastMessage(cause, 'Failed to upload the cover');
      }
    } else if (cover && !coverSavedRef.current) {
      // Nothing is waiting for it any more, so leaving the page must not ask.
      setCover('skipped');
    }

    const complete = !error && !coverError && Object.keys(progress.failures).length === 0;
    const nextReport = complete
      ? null
      : {
          request,
          progress: structuredClone(progress),
          error,
          coverSaved: coverSavedRef.current,
          coverError,
        };
    const kept = Object.values(progress.alreadyPresent);
    if (complete && kept.length > 0) {
      toast.info(`Already in this album, so not added again: ${kept.join(', ')}`);
    }
    setReport(nextReport);
    setIsImporting(false);
    return nextReport;
  };

  return {
    run,
    /**
     * For the work a caller does before it can `run` (creating the album and what it needs):
     * shows the progress and asks before leaving. Call `abort` if that work fails.
     */
    begin: ({ tracks, cover }: Pick<AlbumImportRequest, 'tracks' | 'cover'>) =>
      start({ hasCover: Boolean(cover), trackCount: tracks.length }),
    abort: fail,
    report,
    status,
    redirectIfStillHere,
    isUploadingTracks,
    isUploadingCover,
    isImporting: isImporting || isUploadingTracks || isUploadingCover,
  };
}
