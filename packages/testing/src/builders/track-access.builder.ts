import { rand, randBetweenDate, randPastDate, randUuid } from "@ngneat/falso";
import {
  type TrackAccessModel as TrackAccess,
  AccessRole,
} from "@repo/contracts";

export function trackAccessBuilder(
  overrides?: Partial<TrackAccess>,
): TrackAccess {
  const createdAt = randPastDate();
  return {
    id: randUuid(),
    trackId: randUuid(),
    userId: randUuid(),
    role: rand([AccessRole.owner, AccessRole.editor, AccessRole.viewer]),
    createdAt,
    updatedAt: randBetweenDate({ from: createdAt, to: new Date() }),
    ...overrides,
  };
}
