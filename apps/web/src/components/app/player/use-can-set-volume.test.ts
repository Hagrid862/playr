import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCanSetVolume } from './use-can-set-volume';

describe('useCanSetVolume', () => {
  const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')!;
  const mockVolume = (set: (element: HTMLMediaElement, value: number) => void) => {
    const values = new WeakMap<HTMLMediaElement, number>();
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get(this: HTMLMediaElement) {
        return values.get(this) ?? 1;
      },
      set(this: HTMLMediaElement, value: number) {
        values.set(this, value);
        set(this, value);
      },
    });
    return values;
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', original);
    vi.useRealTimers();
  });

  it('is true where a written volume stays', () => {
    mockVolume(() => {});
    const { result } = renderHook(() => useCanSetVolume());
    act(() => vi.runAllTimers());

    expect(result.current).toBe(true);
  });

  it('is false where the write is ignored', () => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get: () => 1,
      set: () => {},
    });
    const { result } = renderHook(() => useCanSetVolume());

    expect(result.current).toBe(false);
  });

  it('is false where the old volume comes back a moment later', () => {
    const values = mockVolume((element) => {
      setTimeout(() => values.set(element, 1), 0);
    });
    const { result } = renderHook(() => useCanSetVolume());
    act(() => vi.runAllTimers());

    expect(result.current).toBe(false);
  });
});
