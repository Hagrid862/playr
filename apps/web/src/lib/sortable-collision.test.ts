import { closestCenter, pointerWithin } from '@dnd-kit/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sortableCollision } from './sortable-collision';

vi.mock('@dnd-kit/core', () => ({
  pointerWithin: vi.fn(() => []),
  closestCenter: vi.fn(() => []),
}));

type Args = Parameters<typeof sortableCollision>[0];

describe('sortableCollision', () => {
  beforeEach(() => vi.clearAllMocks());

  it('takes the row under a pointer', () => {
    sortableCollision({ pointerCoordinates: { x: 1, y: 1 } } as Args);
    expect(pointerWithin).toHaveBeenCalled();
    expect(closestCenter).not.toHaveBeenCalled();
  });

  it('takes the nearest row for the keyboard', () => {
    sortableCollision({ pointerCoordinates: null } as Args);
    expect(closestCenter).toHaveBeenCalled();
    expect(pointerWithin).not.toHaveBeenCalled();
  });
});
