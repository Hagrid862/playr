import {
  rand,
  randBetweenDate,
  randParagraph,
  randPastDate,
  randSinger,
  randUuid,
} from "@ngneat/falso";
import { Visibility, type ArtistModel as Artist } from "@repo/contracts";

export function artistBuilder(overrides?: Partial<Artist>): Artist {
  const visibility = rand([
    Visibility.public,
    Visibility.private,
    Visibility.community,
  ]);

  const createdAt = randPastDate();
  return {
    id: randUuid(),
    name: randSinger(),
    description: randParagraph(),
    createdAt,
    updatedAt: randBetweenDate({ from: createdAt, to: new Date() }),
    deletedAt: null,
    bannerId: null,
    avatarId: null,
    visibility,
    isCommunity: visibility === Visibility.community,
    verified: false,
    ...overrides,
  };
}
