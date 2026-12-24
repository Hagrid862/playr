import { collectPendingGenreIdsFromBulkTracks } from '@/components/library/albums/resolvePendingGenresForSubmit';
import { apiClient } from '@/lib/api-client';
import { getImportFileHash } from '@/lib/crypto/sha256HexFromBlob';
import { getSessionSignal } from '@/lib/session-boundary';
import {
  getStorageQuotaErrorToastMessage,
  getStorageQuotaExceededDetails,
} from '@/lib/storage-quota-error';
import {
  BulkCreateLibraryTracksResponseSchema,
  BulkUploadTrackAudioResponseSchema,
  type BulkCreateLibraryTracksRequest,
  type BulkCreateLibraryTracksResponse,
  type BulkUploadTrackAudioResponse,
  type ZodAlbumInfer,
} from '@repo/contracts';
import type { BulkTrackItem } from '@/lib/types/library';

/** The most the API accepts in one bulk create. */
const TRACKS_PER_REQUEST = 50;

/** What the server already holds, keyed by `BulkTrackItem.id`, so that a retry resumes. */
export interface ImportProgress {
  /** Server id of every track that exists. */
  trackIds: Record<string, string>;
  /** Tracks whose audio is stored. */
  storedAudio: Record<string, true>;
  /**
   * Title of the track already holding this file: one that was on the album before, or one
   * with a title other than the title that was sent.
   */
  alreadyPresent: Record<string, string>;
  /** Why the latest attempt did not store a track's audio. */
  failures: Record<string, string>;
  /** Staged `local:pending:…` genre id to server id. */
  genreIds: Record<string, string>;
}

export const createImportProgress = (): ImportProgress => ({
  trackIds: {},
  storedAudio: {},
  alreadyPresent: {},
  failures: {},
  genreIds: {},
});

export interface BulkCreateLibraryTracksParams {
  album: ZodAlbumInfer;
  tracks: BulkTrackItem[];
  /** When creating a new album, the API response may not include artists. Pass artistIds explicitly. */
  artistIds?: string[];
  /** Staged `local:pending:…` genre rows; required when any track uses those ids. */
  pendingGenres?: { id: string; name: string }[];
  createLibraryGenre?: (input: { name: string }) => Promise<{ data?: { id: string } }>;
  /** Filled in as the import goes. Pass the same object again to retry. */
  progress?: ImportProgress;
  /** Reports the step under way, and how much of the audio has been sent. */
  onProgress?: (progress: BulkUploadProgress) => void;
}

export type BulkUploadProgress =
  | { phase: 'creating' }
  | { phase: 'uploading'; percent: number | null };

/**
 * Creates tracks a batch at a time and sends each batch's audio, one file per request, before
 * creating the next, so a failure leaves as few tracks without audio as it can. Throws when
 * tracks cannot be created; a file that cannot be uploaded goes into `progress.failures`.
 */
export const bulkCreateLibraryTracks = async ({
  album,
  tracks,
  artistIds: explicitArtistIds,
  pendingGenres,
  createLibraryGenre,
  progress = createImportProgress(),
  onProgress,
}: BulkCreateLibraryTracksParams): Promise<ImportProgress> => {
  const defaultArtistIds = explicitArtistIds?.length
    ? explicitArtistIds
    : (album.artists?.map((a) => a.id) ?? []);
  if (defaultArtistIds.length === 0) {
    throw new Error('Album must have at least one artist');
  }
  progress.failures = {};
  // Hashing and several requests take a while: nothing more may be sent once this account is gone.
  const session = getSessionSignal();

  for (const localId of collectPendingGenreIdsFromBulkTracks(tracks)) {
    if (progress.genreIds[localId]) continue;
    const name = pendingGenres?.find((p) => p.id === localId)?.name.trim();
    if (!name || !createLibraryGenre) {
      throw new Error(
        'Tracks reference new genres that must be created first; pass pendingGenres and createLibraryGenre.',
      );
    }
    session.throwIfAborted();
    const created = await createLibraryGenre({ name });
    if (!created.data?.id) {
      throw new Error('Failed to create genre');
    }
    progress.genreIds[localId] = created.data.id;
  }

  const createTracks = async (batch: BulkTrackItem[]) => {
    const items: BulkCreateLibraryTracksRequest['tracks'] = [];
    for (const track of batch) {
      const item: BulkCreateLibraryTracksRequest['tracks'][number] = {
        title: track.title,
        trackNumber: track.trackNumber,
        diskNumber: track.diskNumber,
        explicit: track.explicit,
        artistIds: track.artistIds?.length ? track.artistIds : defaultArtistIds,
        fileSize: track.file.size,
        fileType: track.file.type,
        fileSha256: await getImportFileHash(track.file),
      };
      if (track.genreIds?.length) {
        item.genreIds = track.genreIds.map((id) => progress.genreIds[id] ?? id);
      }
      items.push(item);
    }

    session.throwIfAborted();
    const response = await apiClient<BulkCreateLibraryTracksResponse>(
      `library/albums/${album.id}/tracks/bulk`,
      { method: 'POST', body: { tracks: items }, zodSchema: BulkCreateLibraryTracksResponseSchema },
    );

    if (!response.success || !response.data?.tracks) {
      throw new Error('Failed to create tracks');
    }
    const created = response.data.tracks;
    if (created.length !== batch.length) {
      throw new Error('Track count mismatch after creation');
    }
    batch.forEach((track, index) => {
      const { id, title } = created[index];
      progress.trackIds[track.id] = id;
      const wasOnAlbum = album.tracks?.some((t) => t.id === id);
      if (title && (wasOnAlbum || title !== track.title.trim())) {
        progress.alreadyPresent[track.id] = title;
      }
    });
  };

  /** What the last refusal said is still free. A larger file cannot fit in it. */
  let room = Number.POSITIVE_INFINITY;
  let storageFull = '';

  // The percentage covers every file this attempt still has to send.
  const unsent = tracks.filter((track) => !progress.storedAudio[track.id]);
  const totalBytes = unsent.reduce((sum, track) => sum + track.file.size, 0);
  let handledBytes = 0;

  const percentAt = (bytes: number) =>
    totalBytes > 0 ? Math.min(100, Math.floor((bytes / totalBytes) * 100)) : null;

  const sendAudio = async (track: BulkTrackItem) => {
    if (track.file.size > room) {
      progress.failures[track.id] = storageFull;
      return;
    }

    const formData = new FormData();
    formData.append('trackIds', JSON.stringify([progress.trackIds[track.id]]));
    formData.append('files', track.file);

    // Nothing is measured until the first bytes of the first file have left.
    onProgress?.({
      phase: 'uploading',
      percent: handledBytes > 0 ? percentAt(handledBytes) : null,
    });
    const onUploadProgress = (percent: number | null) =>
      onProgress?.({
        phase: 'uploading',
        percent:
          percent === null ? null : percentAt(handledBytes + (track.file.size * percent) / 100),
      });

    session.throwIfAborted();
    try {
      await apiClient<BulkUploadTrackAudioResponse>(
        `library/albums/${album.id}/tracks/bulk/audio`,
        {
          method: 'POST',
          body: formData,
          zodSchema: BulkUploadTrackAudioResponseSchema,
          ...(onProgress ? { onUploadProgress } : {}),
        },
      );
      progress.storedAudio[track.id] = true;
    } catch (error) {
      // An aborted upload is not the file's failure, and the files after it must not be sent.
      session.throwIfAborted();
      const message = getStorageQuotaErrorToastMessage(error, 'Upload failed');
      progress.failures[track.id] = message;
      const quota = getStorageQuotaExceededDetails(error);
      if (quota?.usedBytes !== undefined && quota.limitBytes !== undefined) {
        room = Math.max(0, quota.limitBytes - quota.usedBytes);
        storageFull = message;
      }
    }
  };

  const uploadAudio = async (track: BulkTrackItem) => {
    await sendAudio(track);
    handledBytes += track.file.size;
  };

  /** Records a refusal for lack of room. Any other error is not the track's alone. */
  const refused = (track: BulkTrackItem, error: unknown) => {
    const quota = getStorageQuotaExceededDetails(error);
    if (quota?.usedBytes === undefined || quota.limitBytes === undefined) {
      throw error;
    }
    room = Math.max(0, quota.limitBytes - quota.usedBytes);
    storageFull = getStorageQuotaErrorToastMessage(error);
    progress.failures[track.id] = storageFull;
  };

  /**
   * The server takes a batch whole or not at all. When one does not fit, each track is
   * created and sent before the next, so that the ones that fit are saved.
   */
  const createOneByOne = async (batch: BulkTrackItem[]) => {
    for (const track of batch) {
      if (track.file.size > room) {
        progress.failures[track.id] = storageFull;
        continue;
      }
      try {
        await createTracks([track]);
      } catch (error) {
        refused(track, error);
        continue;
      }
      await uploadAudio(track);
    }
  };

  if (tracks.some((track) => !progress.trackIds[track.id])) {
    onProgress?.({ phase: 'creating' });
  }

  for (let start = 0; start < tracks.length; start += TRACKS_PER_REQUEST) {
    const batch = tracks.slice(start, start + TRACKS_PER_REQUEST);
    const missing = batch.filter((track) => !progress.trackIds[track.id]);
    // Tracks an earlier attempt created only need their audio.
    const waiting = batch.filter(
      (track) => progress.trackIds[track.id] && !progress.storedAudio[track.id],
    );

    let fits = true;
    if (missing.length > 0) {
      try {
        await createTracks(missing);
        waiting.push(...missing);
      } catch (error) {
        if (getStorageQuotaExceededDetails(error)?.usedBytes === undefined) throw error;
        fits = false;
      }
    }
    for (const track of waiting) {
      await uploadAudio(track);
    }
    if (!fits) {
      await createOneByOne(missing);
    }
  }

  return progress;
};
