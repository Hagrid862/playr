import { randBetweenDate, randPastDate, randUuid } from "@ngneat/falso";
import { type LibraryAlbumModel as LibraryAlbum } from "@repo/contracts";

export function libraryAlbumBuilder(
  overrides?: Partial<LibraryAlbum>,
): LibraryAlbum {
  const createdAt = randPastDate();
  return {
    id: randUuid(),
    libraryId: randUuid(),
    albumId: randUuid(),
    createdAt,
    updatedAt: randBetweenDate({ from: createdAt, to: new Date() }),
    deletedAt: null,
    ...overrides,
  };
}
