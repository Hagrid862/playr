import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AlbumType, Prisma, Visibility } from '@repo/db';
import { PrismaService } from '@/shared/services/prisma.service';
import type { LibrarySearchResultsData, SearchQuery, SearchResultsData } from '@repo/contracts';
import { buildSearchOrderBy, createNameSearch } from '@/features/search/utils/name-search.sql';
import { applySearchFilters } from '@/features/search/utils/search-filters.sql';

interface RawSearchResult {
  id: string;
  name: string;
  type: 'artist' | 'album' | 'track' | 'playlist' | 'genre';
  visibility: Visibility;
  albumType: AlbumType | null;
  score: number;
  coverUrl: string | null;
  avatarUrl: string | null;
  authors: { id: string; name: string }[] | null;
  createdAt: Date;
  releaseDate: Date | null;
  duration: number | null;
  listenedCount: number | null;
  isPublic: boolean | null;
  isCollaborative: boolean | null;
  explicit: boolean | null;
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(userId: string | null, searchQuery: SearchQuery): Promise<SearchResultsData> {
    let loggedIn = false;

    if (!userId) {
      throw new UnauthorizedException(
        'User token is required. Public and community visibilities are not implemented yet',
      );
    }

    loggedIn = true;

    if (!searchQuery.query || searchQuery.query.trim().length < 2) {
      throw new BadRequestException('Query is too short or invalid');
    }

    const trimmedQuery = searchQuery.query.trim();
    const nameSearch = createNameSearch(trimmedQuery);
    const filters = searchQuery.filters;
    const orderBy = searchQuery.orderBy;
    const page = searchQuery.page;
    const pageSize = searchQuery.pageSize;
    const offset = (page - 1) * pageSize;
    const isAuthenticated = true;

    // ── Determine which entity categories to query ─────────────────────
    const targetCategories = filters?.categories ?? [
      'artist',
      'album',
      'track',
      'playlist',
      'genre',
    ];

    // ── Build per-entity WHERE clauses ─────────────────────────────
    const artistConditions: Prisma.Sql[] = [
      nameSearch.matches('a.name'),
      Prisma.sql`a."deletedAt" IS NULL`,
    ];
    const albumConditions: Prisma.Sql[] = [
      nameSearch.matches('al.name'),
      Prisma.sql`al."deletedAt" IS NULL`,
    ];
    const trackConditions: Prisma.Sql[] = [
      nameSearch.matches('t.title'),
      Prisma.sql`t."deletedAt" IS NULL`,
    ];
    const playlistConditions: Prisma.Sql[] = [
      nameSearch.matches('p.name'),
      Prisma.sql`p."deletedAt" IS NULL`,
    ];
    const genreConditions: Prisma.Sql[] = [
      nameSearch.matches('g.name'),
      Prisma.sql`g."deletedAt" IS NULL`,
    ];

    // ── Visibility & Ownership Checks ──────────────────────────────
    if (!isAuthenticated) {
      artistConditions.push(Prisma.sql`a.visibility = 'public'`);
      albumConditions.push(Prisma.sql`al.visibility = 'public'`);
      trackConditions.push(Prisma.sql`t.visibility = 'public'`);
      playlistConditions.push(Prisma.sql`p."isPublic" = true`);
    } else {
      artistConditions.push(
        Prisma.sql`(a.visibility = 'public' OR EXISTS (SELECT 1 FROM "artist_access" aa WHERE aa."artistId" = a.id AND aa."userId" = ${userId}))`,
      );
      albumConditions.push(
        Prisma.sql`(al.visibility = 'public' OR EXISTS (SELECT 1 FROM "album_access" ala WHERE ala."albumId" = al.id AND ala."userId" = ${userId}))`,
      );
      trackConditions.push(
        Prisma.sql`(t.visibility = 'public' OR EXISTS (SELECT 1 FROM "track_access" ta WHERE ta."trackId" = t.id AND ta."userId" = ${userId}))`,
      );
      playlistConditions.push(
        Prisma.sql`(p."isPublic" = true OR EXISTS (SELECT 1 FROM "libraries" l WHERE l.id = p."libraryId" AND l."userId" = ${userId}) OR (p."artistId" IS NOT NULL AND EXISTS (SELECT 1 FROM "artist_access" aa WHERE aa."artistId" = p."artistId" AND aa."userId" = ${userId})))`,
      );
    }

    applySearchFilters(filters, {
      artist: artistConditions,
      album: albumConditions,
      track: trackConditions,
      playlist: playlistConditions,
    });

    const orderByClause = buildSearchOrderBy(orderBy);

    // ── Build UNION ALL query ─────────────────────────────────────
    const queryParts: Prisma.Sql[] = [];
    let needsUnionAll = false;

    if (targetCategories.includes('artist')) {
      queryParts.push(Prisma.sql`
        SELECT a.id, a.name, 'artist' as type,
               a.visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('a.name')} as score, ${nameSearch.exactScore('a.name')} as "exactScore",
               NULL::text as "coverUrl",
          avatar.url as "avatarUrl",
               '[]'::json as "authors",
          a."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "artists" a
               LEFT JOIN "images" avatar ON a."avatarId" = avatar.id
        WHERE ${Prisma.join(artistConditions, ' AND ')}
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('album')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT al.id, al.name, 'album' as type,
               al.visibility, al.type as "albumType",
               ${nameSearch.score('al.name')} as score, ${nameSearch.exactScore('al.name')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          authors.list as "authors",
               al."createdAt", al."releaseDate",
               NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "albums" al
               LEFT JOIN "images" cover ON al."coverId" = cover.id
               LEFT JOIN LATERAL (
          SELECT json_agg(json_build_object('id', art.id, 'name', art.name)) as list
          FROM "_AlbumArtists" rel
                 JOIN "artists" art ON rel."B" = art.id
          WHERE rel."A" = al.id
            ) authors ON TRUE
        WHERE ${Prisma.join(albumConditions, ' AND ')}
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('track')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT t.id, t.title as name, 'track' as type,
               t.visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('t.title')} as score, ${nameSearch.exactScore('t.title')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          authors.list as "authors",
               t."createdAt", NULL::timestamp as "releaseDate",
          t.duration, t."listenedCount",
               NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          t.explicit as "explicit"
        FROM "tracks" t
               LEFT JOIN "albums" al ON t."albumId" = al.id
               LEFT JOIN "images" cover ON al."coverId" = cover.id
               LEFT JOIN LATERAL (
          SELECT json_agg(json_build_object('id', art.id, 'name', art.name)) as list
          FROM "_TrackArtists" rel
                 JOIN "artists" art ON rel."A" = art.id
          WHERE rel."B" = t.id
            ) authors ON TRUE
        WHERE ${Prisma.join(trackConditions, ' AND ')}
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('playlist')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT p.id, p.name, 'playlist' as type,
               CASE WHEN p."isPublic" THEN 'public'::"Visibility" ELSE 'private'::"Visibility" END as visibility,
               NULL::"AlbumType" as "albumType",
          ${nameSearch.score('p.name')} as score, ${nameSearch.exactScore('p.name')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          '[]'::json as "authors",
          p."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          p."isPublic", p."isCollaborative",
               NULL::boolean as "explicit"
        FROM "playlists" p
               LEFT JOIN "images" cover ON p."coverId" = cover.id
        WHERE ${Prisma.join(playlistConditions, ' AND ')}
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('genre')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT g.id, g.name, 'genre' as type,
               'public'::"Visibility" as visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('g.name')} as score, ${nameSearch.exactScore('g.name')} as "exactScore",
               NULL::text as "coverUrl",
          NULL::text as "avatarUrl",
          '[]'::json as "authors",
          g."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "genres" g
        WHERE ${Prisma.join(genreConditions, ' AND ')}
      `);
    }

    if (queryParts.length === 0) {
      return {
        results: [],
        loggedIn,
        total: 0,
        page,
        pageSize,
        filters: filters ?? null,
        orderBy: orderBy ?? null,
      };
    }

    const combinedQuery = Prisma.join(queryParts, '');

    const countResult = await this.prisma.extended.$queryRaw<{ total: bigint }[]>`
      WITH unified AS (${combinedQuery})
      SELECT COUNT(*) as total FROM unified
    `;
    const total = Number(countResult[0]?.total ?? 0);

    const results = await this.prisma.extended.$queryRaw<RawSearchResult[]>`
      WITH unified AS (${combinedQuery})
      SELECT id, name, type, visibility, "albumType", score, "coverUrl", "avatarUrl", authors,
             "createdAt", "releaseDate", duration, "listenedCount", "isPublic", "isCollaborative", "explicit"
      FROM unified
      ORDER BY ${Prisma.raw(orderByClause)}
        LIMIT ${pageSize} OFFSET ${offset}
    `;

    return {
      results: results.map((r: RawSearchResult) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        visibility: r.visibility,
        albumType: r.albumType,
        score: r.score,
        releaseDate: r.releaseDate,
        duration: r.duration,
        listenedCount: r.listenedCount,
        explicit: r.explicit,
        coverUrl: r.coverUrl,
        avatarUrl: r.avatarUrl,
        authors: r.authors ?? [],
      })),
      loggedIn,
      total,
      page,
      pageSize,
      filters: filters ?? null,
      orderBy: orderBy ?? null,
    };
  }

  async librarySearch(userId: string, searchQuery: SearchQuery): Promise<LibrarySearchResultsData> {
    if (!searchQuery.query || searchQuery.query.trim().length < 2) {
      throw new BadRequestException('Query is too short or invalid');
    }

    const trimmedQuery = searchQuery.query.trim();
    const nameSearch = createNameSearch(trimmedQuery);
    const filters = searchQuery.filters;
    const orderBy = searchQuery.orderBy;
    const page = searchQuery.page;
    const pageSize = searchQuery.pageSize;
    const offset = (page - 1) * pageSize;

    const targetCategories = filters?.categories ?? [
      'artist',
      'album',
      'track',
      'playlist',
      'genre',
    ];

    // ── Build per-entity WHERE clauses ─────────────────────────────
    const artistConditions: Prisma.Sql[] = [
      Prisma.sql`l."userId" = ${userId}`,
      nameSearch.matches('a.name'),
      Prisma.sql`a."deletedAt" IS NULL`,
    ];
    const albumConditions: Prisma.Sql[] = [
      Prisma.sql`l."userId" = ${userId}`,
      nameSearch.matches('al.name'),
      Prisma.sql`al."deletedAt" IS NULL`,
    ];
    const trackConditions: Prisma.Sql[] = [
      Prisma.sql`l."userId" = ${userId}`,
      nameSearch.matches('t.title'),
      Prisma.sql`t."deletedAt" IS NULL`,
    ];
    const playlistConditions: Prisma.Sql[] = [
      Prisma.sql`l."userId" = ${userId}`,
      nameSearch.matches('p.name'),
      Prisma.sql`p."deletedAt" IS NULL`,
    ];

    applySearchFilters(filters, {
      artist: artistConditions,
      album: albumConditions,
      track: trackConditions,
      playlist: playlistConditions,
    });

    const orderByClause = buildSearchOrderBy(orderBy);

    // ── Build UNION ALL query ─────────────────────────────────────
    const queryParts: Prisma.Sql[] = [];
    let needsUnionAll = false;

    if (targetCategories.includes('artist')) {
      queryParts.push(Prisma.sql`
        SELECT a.id, a.name, 'artist' as type,
               a.visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('a.name')} as score, ${nameSearch.exactScore('a.name')} as "exactScore",
               NULL::text as "coverUrl",
          avatar.url as "avatarUrl",
               '[]'::json as "authors",
          a."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "artists" a
               JOIN "library_artists" la ON a.id = la."artistId"
               JOIN "libraries" l ON la."libraryId" = l.id
               LEFT JOIN "images" avatar ON a."avatarId" = avatar.id
        WHERE ${Prisma.join(artistConditions, ' AND ')} AND a.visibility = ${filters?.visibility ?? 'public'}::"Visibility"
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('album')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT al.id, al.name, 'album' as type,
               al.visibility, al.type as "albumType",
               ${nameSearch.score('al.name')} as score, ${nameSearch.exactScore('al.name')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          authors.list as "authors",
               al."createdAt", al."releaseDate",
               NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "albums" al
               JOIN "library_albums" lb ON al.id = lb."albumId"
               JOIN "libraries" l ON lb."libraryId" = l.id
               LEFT JOIN "images" cover ON al."coverId" = cover.id
               LEFT JOIN LATERAL (
          SELECT json_agg(json_build_object('id', art.id, 'name', art.name)) as list
          FROM "_AlbumArtists" rel
                 JOIN "artists" art ON rel."B" = art.id
          WHERE rel."A" = al.id
            ) authors ON TRUE
        WHERE ${Prisma.join(albumConditions, ' AND ')} AND al.visibility = ${filters?.visibility ?? 'public'}::"Visibility"
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('track')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT t.id, t.title as name, 'track' as type,
               t.visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('t.title')} as score, ${nameSearch.exactScore('t.title')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          authors.list as "authors",
               t."createdAt", NULL::timestamp as "releaseDate",
          t.duration, t."listenedCount",
               NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          t.explicit as "explicit"
        FROM "tracks" t
               JOIN "library_tracks" lt ON t.id = lt."trackId"
               JOIN "libraries" l ON lt."libraryId" = l.id
               LEFT JOIN "albums" al ON t."albumId" = al.id
               LEFT JOIN "images" cover ON al."coverId" = cover.id
               LEFT JOIN LATERAL (
          SELECT json_agg(json_build_object('id', art.id, 'name', art.name)) as list
          FROM "_TrackArtists" rel
                 JOIN "artists" art ON rel."A" = art.id
          WHERE rel."B" = t.id
            ) authors ON TRUE
        WHERE ${Prisma.join(trackConditions, ' AND ')} AND t.visibility = ${filters?.visibility ?? 'public'}::"Visibility"
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('playlist')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT p.id, p.name, 'playlist' as type,
               CASE WHEN p."isPublic" THEN 'public'::"Visibility" ELSE 'private'::"Visibility" END as visibility,
               NULL::"AlbumType" as "albumType",
          ${nameSearch.score('p.name')} as score, ${nameSearch.exactScore('p.name')} as "exactScore",
               cover.url as "coverUrl",
               NULL::text as "avatarUrl",
          '[]'::json as "authors",
          p."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          p."isPublic", p."isCollaborative",
               NULL::boolean as "explicit"
        FROM "playlists" p
               JOIN "libraries" l ON p."libraryId" = l.id
               LEFT JOIN "images" cover ON p."coverId" = cover.id
        WHERE ${Prisma.join(playlistConditions, ' AND ')}
      `);
      needsUnionAll = true;
    }

    if (targetCategories.includes('genre')) {
      if (needsUnionAll) queryParts.push(Prisma.sql` UNION ALL `);
      queryParts.push(Prisma.sql`
        SELECT g.id, g.name, 'genre' as type,
               'public'::"Visibility" as visibility, NULL::"AlbumType" as "albumType",
          ${nameSearch.score('g.name')} as score, ${nameSearch.exactScore('g.name')} as "exactScore",
               NULL::text as "coverUrl",
          NULL::text as "avatarUrl",
          '[]'::json as "authors",
          g."createdAt", NULL::timestamp as "releaseDate",
          NULL::integer as duration, NULL::integer as "listenedCount",
          NULL::boolean as "isPublic", NULL::boolean as "isCollaborative",
          NULL::boolean as "explicit"
        FROM "genres" g
               LEFT JOIN "libraries" l ON g."libraryId" = l.id
        WHERE (l."userId" = ${userId} OR (g."libraryId" IS NULL AND g.kind = 'system'::"GenreKind"))
          AND ${nameSearch.matches('g.name')}
          AND g."deletedAt" IS NULL
      `);
    }

    if (queryParts.length === 0) {
      return {
        results: [],
        total: 0,
        page,
        pageSize,
        filters: filters ?? null,
        orderBy: orderBy ?? null,
      };
    }

    const combinedQuery = Prisma.join(queryParts, '');

    const countResult = await this.prisma.extended.$queryRaw<{ total: bigint }[]>`
      WITH unified AS (${combinedQuery})
      SELECT COUNT(*) as total FROM unified
    `;
    const total = Number(countResult[0]?.total ?? 0);

    const results = await this.prisma.extended.$queryRaw<RawSearchResult[]>`
      WITH unified AS (${combinedQuery})
      SELECT id, name, type, visibility, "albumType", score, "coverUrl", "avatarUrl", authors,
             "createdAt", "releaseDate", duration, "listenedCount", "isPublic", "isCollaborative", "explicit"
      FROM unified
      ORDER BY ${Prisma.raw(orderByClause)}
        LIMIT ${pageSize} OFFSET ${offset}
    `;

    return {
      results: results.map((r: RawSearchResult) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        visibility: r.visibility,
        albumType: r.albumType,
        score: r.score,
        releaseDate: r.releaseDate,
        duration: r.duration,
        listenedCount: r.listenedCount,
        explicit: r.explicit,
        coverUrl: r.coverUrl,
        avatarUrl: r.avatarUrl,
        authors: r.authors ?? [],
      })),
      total,
      page,
      pageSize,
      filters: filters ?? null,
      orderBy: orderBy ?? null,
    };
  }
}
