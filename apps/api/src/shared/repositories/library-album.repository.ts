import { NAME_COLLATION, sqlDirection } from '@/common/library-sort-sql';
import type { LibraryListSortOrder } from '@repo/contracts';
import { Injectable } from '@nestjs/common';
import {
  LibraryAlbum,
  LibraryAlbumCreateInput,
  LibraryAlbumGetPayload,
  LibraryAlbumOrderByWithRelationInput,
  LibraryAlbumUpdateInput,
  LibraryAlbumWhereInput,
  Prisma,
} from '@repo/db';
import { PrismaService } from '../services/prisma.service';

function mergeLibraryAlbumWhere(where: LibraryAlbumWhereInput): LibraryAlbumWhereInput {
  const { album, ...rest } = where;
  return {
    ...rest,
    album: {
      ...((album as object) || {}),
      deletedAt: null,
    },
  };
}

@Injectable()
export class LibraryAlbumRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────────────────────────────────────────
  // QUERIES
  // ─────────────────────────────────────────────────────────────

  async getById(id: string): Promise<LibraryAlbum | null>;
  async getById<T extends Prisma.LibraryAlbumInclude>(
    id: string,
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }> | null>;
  /**
   * Gets a single record by its ID.
   * @param id Record identifier.
   * @param options Optional include or query options.
   * @returns Matching record when found, otherwise null.
   */
  async getById(
    id: string,
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<
    LibraryAlbum | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }> | null
  > {
    const row = await this.prisma.client.libraryAlbum.findUnique({
      where: { id },
      ...(options?.include ? { include: options.include } : {}),
    });
    if (!row || row.deletedAt) {
      return null;
    }
    return row;
  }

  async getByLibraryAndAlbum(libraryId: string, albumId: string): Promise<LibraryAlbum | null>;
  async getByLibraryAndAlbum<T extends Prisma.LibraryAlbumInclude>(
    libraryId: string,
    albumId: string,
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }> | null>;
  /**
   * Gets a library-album link by library ID and album ID.
   * @param libraryId libraryId to match.
   * @param albumId albumId to match.
   * @param options Optional include or query options.
   * @returns Matching record when found, otherwise null.
   */
  async getByLibraryAndAlbum(
    libraryId: string,
    albumId: string,
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<
    LibraryAlbum | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }> | null
  > {
    return await this.prisma.client.libraryAlbum.findFirst({
      where: mergeLibraryAlbumWhere({ libraryId, albumId }),
      ...(options?.include ? { include: options.include } : {}),
    });
  }

  async getPaginated(
    page: number,
    limit: number,
    filter?: LibraryAlbumWhereInput,
    orderBy?: LibraryAlbumOrderByWithRelationInput | LibraryAlbumOrderByWithRelationInput[],
  ): Promise<LibraryAlbum[]>;
  async getPaginated<T extends Prisma.LibraryAlbumInclude>(
    page: number,
    limit: number,
    filter: LibraryAlbumWhereInput | undefined,
    orderBy:
      | LibraryAlbumOrderByWithRelationInput
      | LibraryAlbumOrderByWithRelationInput[]
      | undefined,
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>[]>;
  /**
   * Returns a paginated list of matching records.
   * @param page 1-based page index.
   * @param limit Maximum rows to return.
   * @param filter Filter criteria for matching rows.
   * @param orderBy Sort order for the query.
   * @param options Optional include or query options.
   * @returns Records that match the query criteria.
   */
  async getPaginated(
    page: number,
    limit: number,
    filter?: LibraryAlbumWhereInput,
    orderBy?: LibraryAlbumOrderByWithRelationInput | LibraryAlbumOrderByWithRelationInput[],
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<LibraryAlbum[] | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }>[]> {
    const { album, ...rest } = filter || {};
    return await this.prisma.client.libraryAlbum.findMany({
      take: limit,
      skip: (page - 1) * limit,
      where: {
        ...rest,
        deletedAt:
          filter && 'deletedAt' in filter && filter.deletedAt !== undefined
            ? filter.deletedAt
            : null,
        album: {
          ...((album as object) || {}),
          deletedAt: null,
        },
      },
      orderBy,
      ...(options?.include ? { include: options.include } : {}),
    });
  }

  // ─────────────────────────────────────────────────────────────
  // UTILS
  // ─────────────────────────────────────────────────────────────
  /**
   * Checks whether a matching record currently exists.
   * @param id Record identifier.
   * @returns True when a matching record exists.
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.prisma.client.libraryAlbum.count({
      where: { id, deletedAt: null },
    });
    return count > 0;
  }
  /**
   * Checks whether a library-album link exists for the provided IDs.
   * @param libraryId libraryId to match.
   * @param albumId albumId to match.
   * @returns True when a matching record exists.
   */
  async existsForLibraryAndAlbum(libraryId: string, albumId: string): Promise<boolean> {
    const count = await this.prisma.client.libraryAlbum.count({
      where: mergeLibraryAlbumWhere({ libraryId, albumId }),
    });
    return count > 0;
  }
  /**
   * Lists the ids of every matching record, to be ordered by `getSortedPageIds`.
   * @param where Where clause constraints.
   * @returns Ids of all matching records.
   */
  async listIds(where?: LibraryAlbumWhereInput): Promise<string[]> {
    const { album, ...rest } = where || {};
    const rows = await this.prisma.client.libraryAlbum.findMany({
      where: {
        ...rest,
        deletedAt: null,
        album: {
          ...((album as object) || {}),
          deletedAt: null,
        },
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /**
   * One page of `ids` in the requested order. Prisma cannot order by a collation or by the first
   * name of a many-to-many relation, hence the SQL. The unknown album bucket always goes last.
   */
  async getSortedPageIds(params: {
    ids: string[];
    sortBy: 'name' | 'artist' | 'year';
    sortOrder: LibraryListSortOrder;
    page: number;
    limit: number;
  }): Promise<string[]> {
    const { ids, sortBy, sortOrder, page, limit } = params;
    if (ids.length === 0) return [];
    const direction = sqlDirection(sortOrder);
    const primary = {
      name: Prisma.sql`a.name ${NAME_COLLATION} ${direction}`,
      artist: Prisma.sql`(
          SELECT MIN(ar.name ${NAME_COLLATION})
          FROM "_AlbumArtists" aa
          INNER JOIN artists ar ON ar.id = aa."B"
          WHERE aa."A" = a.id AND ar."deletedAt" IS NULL
        ) ${direction}, a."releaseDate" DESC NULLS LAST`,
      // Stored as local midnight, so 1 January can be 31 December in UTC.
      year: Prisma.sql`EXTRACT(YEAR FROM a."releaseDate" + INTERVAL '12 hours') ${direction}`,
    }[sortBy];

    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
      SELECT la.id
      FROM library_albums la
      INNER JOIN albums a ON a.id = la."albumId"
      WHERE la.id = ANY(${ids})
      ORDER BY (a."systemKind" = 'unknown_bucket'), ${primary}, a.name ${NAME_COLLATION}, la.id
      LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `;
    return rows.map((row) => row.id);
  }

  async findManyByIdsOrdered<T extends Prisma.LibraryAlbumInclude>(
    ids: string[],
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.client.libraryAlbum.findMany({
      where: { id: { in: ids } },
      include: options.include,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids
      .map((id) => byId.get(id))
      .filter((row): row is LibraryAlbumGetPayload<{ include: T }> => row !== undefined);
  }

  /**
   * Counts records that match the provided filters.
   * @param where Where clause constraints.
   * @returns Number of matching records.
   */
  async count(where?: LibraryAlbumWhereInput): Promise<number> {
    const { album, ...rest } = where || {};
    return await this.prisma.client.libraryAlbum.count({
      where: {
        ...rest,
        deletedAt:
          where && 'deletedAt' in where && where.deletedAt !== undefined ? where.deletedAt : null,
        album: {
          ...((album as object) || {}),
          deletedAt: null,
        },
      },
    });
  }

  // ─────────────────────────────────────────────────────────────
  // CREATE
  // ─────────────────────────────────────────────────────────────

  async create(data: LibraryAlbumCreateInput): Promise<LibraryAlbum>;
  async create<T extends Prisma.LibraryAlbumInclude>(
    data: LibraryAlbumCreateInput,
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>>;
  /**
   * Creates a new record with the provided data.
   * @param data Data payload to persist.
   * @param options Optional include or query options.
   * @returns Created record. Includes related entities when `options.include` is provided.
   */
  async create(
    data: LibraryAlbumCreateInput,
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<LibraryAlbum | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }>> {
    return await this.prisma.client.libraryAlbum.create({
      data,
      ...(options?.include ? { include: options.include } : {}),
    });
  }

  async createMany(data: Prisma.LibraryAlbumCreateManyInput[]): Promise<LibraryAlbum[]>;
  async createMany<T extends Prisma.LibraryAlbumInclude>(
    data: Prisma.LibraryAlbumCreateManyInput[],
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>[]>;
  /**
   * Creates multiple records in a single operation.
   * @param data Data payload to persist.
   * @param options Optional include or query options.
   * @returns Created records. Includes related entities when `options.include` is provided.
   */
  async createMany(
    data: Prisma.LibraryAlbumCreateManyInput[],
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<LibraryAlbum[] | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }>[]> {
    return await this.prisma.client.libraryAlbum.createManyAndReturn({
      data,
      ...(options?.include ? { include: options.include } : {}),
    });
  }

  // ─────────────────────────────────────────────────────────────
  // UPDATE
  // ─────────────────────────────────────────────────────────────

  async update(id: string, data: LibraryAlbumUpdateInput): Promise<LibraryAlbum>;
  async update<T extends Prisma.LibraryAlbumInclude>(
    id: string,
    data: LibraryAlbumUpdateInput,
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>>;
  /**
   * Updates an existing record with the provided data.
   * @param id Record identifier.
   * @param data Data payload to persist.
   * @param options Optional include or query options.
   * @returns Updated record. Includes related entities when `options.include` is provided.
   * @throws Error if no matching record is found for this strict write operation.
   */
  async update(
    id: string,
    data: LibraryAlbumUpdateInput,
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<LibraryAlbum | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }>> {
    return await this.prisma.client.libraryAlbum.update({
      data,
      where: { id },
      ...(options?.include ? { include: options.include } : {}),
    });
  }
  async updateMany(
    updates: { id: string; data: LibraryAlbumUpdateInput }[],
  ): Promise<LibraryAlbum[]>;
  async updateMany<T extends Prisma.LibraryAlbumInclude>(
    updates: { id: string; data: LibraryAlbumUpdateInput }[],
    options: { include: T },
  ): Promise<LibraryAlbumGetPayload<{ include: T }>[]>;
  /**
   * Updates multiple existing records in a single operation.
   * @param updates List of record IDs and update payloads to apply.
   * @param options Optional include or query options.
   * @returns Updated records. Includes related entities when `options.include` is provided.
   */
  async updateMany(
    updates: { id: string; data: LibraryAlbumUpdateInput }[],
    options?: { include: Prisma.LibraryAlbumInclude },
  ): Promise<LibraryAlbum[] | LibraryAlbumGetPayload<{ include: Prisma.LibraryAlbumInclude }>[]> {
    return await this.prisma.mainClient.$transaction(
      updates.map(({ id, data }) =>
        this.prisma.client.libraryAlbum.update({
          where: { id },
          data,
          ...(options?.include ? { include: options.include } : {}),
        }),
      ),
    );
  }

  // ─────────────────────────────────────────────────────────────
  // DELETE
  // ─────────────────────────────────────────────────────────────
  /**
   * Permanently deletes a single record by ID.
   * @param id Record identifier.
   * @returns Deleted record.
   * @throws Error if no matching record is found for this strict write operation.
   * @warning Permanently deletes records, including soft-deleted rows.
   */
  async delete(id: string): Promise<LibraryAlbum> {
    return await this.prisma.client.libraryAlbum.delete({ where: { id } });
  }
  /**
   * Soft-deletes a single record by setting its deletion timestamp.
   * @param id Record identifier.
   * @returns The resulting record after the write operation.
   * @throws Error if no matching record is found for this strict write operation.
   */
  async softDelete(id: string): Promise<LibraryAlbum> {
    return await this.prisma.client.libraryAlbum.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
  /**
   * Permanently deletes multiple records by their IDs.
   * @param ids Record identifiers to match.
   * @returns Pre-delete snapshots of deleted records.
   * @warning Permanently deletes records, including soft-deleted rows.
   */
  async deleteMany(ids: string[]): Promise<LibraryAlbum[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.prisma.client.libraryAlbum.findMany({
      where: { id: { in: ids } },
    });
    await this.prisma.client.libraryAlbum.deleteMany({
      where: { id: { in: ids } },
    });
    return rows;
  }
  /**
   * Soft-deletes multiple records by setting their deletion timestamps.
   * @param ids Record identifiers to match.
   * @returns The resulting record after the write operation.
   */
  async softDeleteMany(ids: string[]): Promise<LibraryAlbum[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.prisma.client.libraryAlbum.findMany({
      where: { id: { in: ids }, deletedAt: null },
    });
    await this.prisma.client.libraryAlbum.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return rows;
  }
}
