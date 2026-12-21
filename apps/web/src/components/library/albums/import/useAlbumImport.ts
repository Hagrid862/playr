import { useCreateLibraryGenre } from '@/hooks/api/library-genres/useCreateLibraryGenre';
import { useUploadLibraryAlbumCover } from '@/hooks/api/library-albums/useUploadLibraryAlbumCover';
import {
  createImportProgress,
  type ImportProgress,
} from '@/hooks/api/library-tracks/requests/bulkCreateLibraryTracks';
import { useBulkCreateLibraryTracks } from '@/hooks/api/library-tracks/useBulkCreateLibraryTracks';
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

  /** Resolves to `null` when everything is saved. */
  const run = async (request: AlbumImportRequest): Promise<AlbumImportReport | null> => {
    const { album, tracks, cover, artistIds, pendingGenres } = request;
    const progress = progressRef.current;
    let error: string | null = null;
    let coverError: string | null = null;
    setIsImporting(true);

    try {
      if (tracks.length > 0) {
        await bulkCreateTracks({
          album,
          tracks,
          artistIds,
          pendingGenres,
          createLibraryGenre,
          progress,
        });
      }
    } catch (cause) {
      console.error(cause);
      error = getStorageQuotaErrorToastMessage(cause, 'Failed to create tracks');
    }

    // The cover goes last, so an import that saved no tracks leaves the album as it was.
    const everyTrackRefused =
      Object.keys(progress.failures).length > 0 && Object.keys(progress.trackIds).length === 0;
    if (!error && !everyTrackRefused && cover && !coverSavedRef.current) {
      try {
        await uploadCover({ id: album.id, file: cover });
        coverSavedRef.current = true;
      } catch (cause) {
        console.error(cause);
        coverError = getStorageQuotaErrorToastMessage(cause, 'Failed to upload the cover');
      }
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
    report,
    isUploadingTracks,
    isUploadingCover,
    isImporting: isImporting || isUploadingTracks || isUploadingCover,
  };
}
