import type { SearchQuery } from '@repo/contracts';
import { Prisma } from '@repo/db';

/** WHERE clauses of each searched entity, under the table aliases a, al, t and p. */
export interface SearchConditions {
  artist: Prisma.Sql[];
  album: Prisma.Sql[];
  track: Prisma.Sql[];
  playlist: Prisma.Sql[];
}

/**
 * Appends the request's filters to the clauses of the global and the library
 * search. Who may see a row is decided by the caller.
 */
export function applySearchFilters(
  filters: SearchQuery['filters'],
  {
    artist: artistConditions,
    album: albumConditions,
    track: trackConditions,
    playlist: playlistConditions,
  }: SearchConditions,
): void {
  if (filters?.visibility) {
    const vis = filters.visibility;
    artistConditions.push(Prisma.sql`a.visibility = ${vis}::"Visibility"`);
    albumConditions.push(Prisma.sql`al.visibility = ${vis}::"Visibility"`);
    trackConditions.push(Prisma.sql`t.visibility = ${vis}::"Visibility"`);

    if (vis === 'public') {
      playlistConditions.push(Prisma.sql`p."isPublic" = true`);
    } else if (vis === 'private') {
      playlistConditions.push(Prisma.sql`p."isPublic" = false`);
    }
  }

  // Artist Filters
  if (filters?.artist?.verified === true) {
    artistConditions.push(Prisma.sql`a.verified = true`);
  }
  if (filters?.artist?.isCommunity !== undefined) {
    artistConditions.push(Prisma.sql`a."isCommunity" = ${filters.artist.isCommunity}`);
  }

  // Cross-entity Verified Artist Filter
  const isVerifiedOnly =
    filters?.artist?.verified || filters?.album?.verified || filters?.track?.verified;
  if (isVerifiedOnly) {
    albumConditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "_AlbumArtists" rel JOIN "artists" art ON rel."B" = art.id WHERE rel."A" = al.id AND art.verified = true)`,
    );
    trackConditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "_TrackArtists" rel JOIN "artists" art ON rel."A" = art.id WHERE rel."B" = t.id AND art.verified = true)`,
    );
  }

  if (filters?.album?.type) {
    albumConditions.push(Prisma.sql`al.type = ${filters.album.type}::"AlbumType"`);
  }
  if (filters?.album?.releaseDateFrom) {
    albumConditions.push(
      Prisma.sql`al."releaseDate" >= ${new Date(filters.album.releaseDateFrom)}`,
    );
  }
  if (filters?.album?.releaseDateTo) {
    albumConditions.push(Prisma.sql`al."releaseDate" <= ${new Date(filters.album.releaseDateTo)}`);
  }

  if (filters?.track?.explicit !== undefined) {
    trackConditions.push(Prisma.sql`t.explicit = ${filters.track.explicit}`);
  }
  if (filters?.track?.durationFrom !== undefined) {
    trackConditions.push(Prisma.sql`t.duration >= ${filters.track.durationFrom}`);
  }
  if (filters?.track?.durationTo !== undefined) {
    trackConditions.push(Prisma.sql`t.duration <= ${filters.track.durationTo}`);
  }
  if (filters?.track?.minListenedCount !== undefined) {
    trackConditions.push(Prisma.sql`t."listenedCount" >= ${filters.track.minListenedCount}`);
  }

  if (filters?.playlist?.isPublic !== undefined) {
    playlistConditions.push(Prisma.sql`p."isPublic" = ${filters.playlist.isPublic}`);
  }
  if (filters?.playlist?.isCollaborative !== undefined) {
    playlistConditions.push(Prisma.sql`p."isCollaborative" = ${filters.playlist.isCollaborative}`);
  }
}
