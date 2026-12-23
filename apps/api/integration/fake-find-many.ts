type Row = { id: string; createdAt: Date };
type OrderBy = Record<string, 'asc' | 'desc'>;
type FindManyArgs = { orderBy?: OrderBy | OrderBy[]; skip?: number; take?: number };

/**
 * Answers like Prisma's `findMany` for `orderBy` on scalar fields, `skip` and `take`.
 * Without `orderBy` the rows keep their insertion order, as a small table usually does.
 */
export function fakeFindMany<T extends Row>(rows: T[]) {
  return ({ orderBy, skip = 0, take = rows.length }: FindManyArgs = {}) => {
    const orders = [orderBy ?? []].flat().flatMap((order) => Object.entries(order));
    const sorted = [...rows].sort((a, b) => {
      for (const [field, direction] of orders) {
        const x = a[field as keyof Row];
        const y = b[field as keyof Row];
        if (x < y) return direction === 'asc' ? -1 : 1;
        if (x > y) return direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
    return Promise.resolve(sorted.slice(skip, skip + take));
  };
}

/** `count` rows, oldest first, ids `<prefix>-01` upwards. */
export function rowsAddedInOrder<T extends object>(
  count: number,
  prefix: string,
  build: (id: string, createdAt: Date) => T,
): T[] {
  return Array.from({ length: count }, (_, index) =>
    build(
      `${prefix}-${String(index + 1).padStart(2, '0')}`,
      new Date(Date.UTC(2026, 0, index + 1)),
    ),
  );
}
