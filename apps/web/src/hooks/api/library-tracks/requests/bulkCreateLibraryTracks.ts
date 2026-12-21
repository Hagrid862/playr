import { collectPendingGenreIdsFromBulkTracks } from '@/components/library/albums/resolvePendingGenresForSubmit';
import { apiClient } from '@/lib/api-client';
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
  /** Why the latest attempt did not store a track's audio. */
  failures: Record<string, string>;
  /** Staged `local:pending:…` genre id to server id. */
  genreIds: Record<string, string>;
}

export const createImportProgress = (): ImportProgress => ({
  trackIds: {},
  storedAudio: {},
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
}

/**
 * Creates the tracks, then sends their audio one file per request, so that a failure loses one
 * file and the ones already stored are known. Throws when tracks cannot be created; a file that
 * cannot be uploaded is recorded in `progress.failures` instead.
 */
export const bulkCreateLibraryTracks = async ({
  album,
  tracks,
  artistIds: explicitArtistIds,
  pendingGenres,
  createLibraryGenre,
  progress = createImportProgress(),
}: BulkCreateLibraryTracksParams): Promise<ImportProgress> => {
  const defaultArtistIds = explicitArtistIds?.length
    ? explicitArtistIds
    : (album.artists?.map((a) => a.id) ?? []);
  if (defaultArtistIds.length === 0) {
    throw new Error('Album must have at least one artist');
  }
  progress.failures = {};

  for (const localId of collectPendingGenreIdsFromBulkTracks(tracks)) {
    if (progress.genreIds[localId]) continue;
    const name = pendingGenres?.find((p) => p.id === localId)?.name.trim();
    if (!name || !createLibraryGenre) {
      throw new Error(
        'Tracks reference new genres that must be created first; pass pendingGenres and createLibraryGenre.',
      );
    }
    const created = await createLibraryGenre({ name });
    if (!created.data?.id) {
      throw new Error('Failed to create genre');
    }
    progress.genreIds[localId] = created.data.id;
  }

  const missing = tracks.filter((track) => !progress.trackIds[track.id]);
  for (let start = 0; start < missing.length; start += TRACKS_PER_REQUEST) {
    const batch = missing.slice(start, start + TRACKS_PER_REQUEST);
    const request: BulkCreateLibraryTracksRequest = {
      tracks: batch.map((track) => {
        const item: BulkCreateLibraryTracksRequest['tracks'][number] = {
          title: track.title,
          trackNumber: track.trackNumber,
          diskNumber: track.diskNumber,
          explicit: track.explicit,
          artistIds: track.artistIds?.length ? track.artistIds : defaultArtistIds,
          fileSize: track.file.size,
          fileType: track.file.type,
        };
        if (track.genreIds?.length) {
          item.genreIds = track.genreIds.map((id) => progress.genreIds[id] ?? id);
        }
        return item;
      }),
    };

    const response = await apiClient<BulkCreateLibraryTracksResponse>(
      `library/albums/${album.id}/tracks/bulk`,
      { method: 'POST', body: request, zodSchema: BulkCreateLibraryTracksResponseSchema },
    );

    if (!response.success || !response.data?.tracks) {
      throw new Error('Failed to create tracks');
    }
    const created = response.data.tracks;
    if (created.length !== batch.length) {
      throw new Error('Track count mismatch after creation');
    }
    batch.forEach((track, index) => {
      progress.trackIds[track.id] = created[index].id;
    });
  }

  let storageFull: string | null = null;
  for (const track of tracks) {
    if (progress.storedAudio[track.id]) continue;
    if (storageFull) {
      progress.failures[track.id] = storageFull;
      continue;
    }

    const formData = new FormData();
    formData.append('trackIds', JSON.stringify([progress.trackIds[track.id]]));
    formData.append('files', track.file);

    try {
      await apiClient<BulkUploadTrackAudioResponse>(
        `library/albums/${album.id}/tracks/bulk/audio`,
        { method: 'POST', body: formData, zodSchema: BulkUploadTrackAudioResponseSchema },
      );
      progress.storedAudio[track.id] = true;
    } catch (error) {
      const message = getStorageQuotaErrorToastMessage(error, 'Upload failed');
      progress.failures[track.id] = message;
      // A full quota will not take the next file either; do not send it just to hear that.
      if (getStorageQuotaExceededDetails(error)?.usedBytes !== undefined) {
        storageFull = message;
      }
    }
  }

  return progress;
};
