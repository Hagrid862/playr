import { randUuid } from "@ngneat/falso";
import { type CreateLibraryAlbumRequest, AlbumType } from "@repo/contracts";

export function createLibraryAlbumRequestBuilder(
  overrides?: Partial<CreateLibraryAlbumRequest>,
): CreateLibraryAlbumRequest {
  return {
    name: "Test Album",
    description: "Test album description",
    type: AlbumType.album,
    artistIds: [randUuid()],
    releaseDate: null,
    ...overrides,
  };
}
