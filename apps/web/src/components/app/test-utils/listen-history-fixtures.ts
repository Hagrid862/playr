import type { GetListenHistoryResponse, PlaybackTrack, ZodTrack } from '@repo/contracts';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { albumBuilder, artistBuilder, trackBuilder } from '@repo/testing/builders';

export function buildHistoryTrack(id: string, title = `Song ${id}`): ZodTrack {
  const album = albumBuilder({ id: `album-${id}`, name: `Album ${id}` });
  const artist = artistBuilder({ id: `artist-${id}`, name: `Artist ${id}` });
  return {
    ...trackBuilder({ id, title, albumId: album.id }),
    album,
    artists: [artist],
  };
}

/** The player's current track for the history track `id`. */
export function buildCurrentTrack(id: string): PlaybackTrack {
  return zodTrackToPlaybackTrack(buildHistoryTrack(id));
}

type HistoryPageOptions = {
  page?: number;
  limit?: number;
  total?: number;
  /** Prefix of the generated listen ids; change it to simulate a new head. */
  listenIdPrefix?: string;
};

/** One listen-history page (newest first) listening to `trackIds` in order. */
export function buildHistoryPage(
  trackIds: string[],
  {
    page = 1,
    limit = 50,
    total = trackIds.length,
    listenIdPrefix = 'listen',
  }: HistoryPageOptions = {},
): GetListenHistoryResponse {
  return {
    success: true,
    data: {
      items: trackIds.map((trackId, index) => ({
        id: `${listenIdPrefix}-${page}-${index}`,
        listenedAt: '2026-01-01T00:00:00.000Z',
        durationMs: 1000,
        completed: false,
        track: buildHistoryTrack(trackId),
      })),
      total,
      page,
      limit,
    },
    error: null,
    meta: { timestamp: '2026-01-01T00:00:00.000Z', requestId: 'req-test', path: '/history' },
  };
}
