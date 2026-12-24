import { closestCenter, pointerWithin, type CollisionDetection } from '@dnd-kit/core';

/**
 * A pointer drops onto the row under it. The keyboard has no pointer, and `pointerWithin`
 * would find nothing for it, so it takes the nearest row.
 */
export const sortableCollision: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);
