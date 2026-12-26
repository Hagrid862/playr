import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coverScreenWhenInstalledUpright } from './standalone-viewport';

const BASE = 'width=device-width, initial-scale=1.0';

function mockMedia({ standalone, portrait }: { standalone: boolean; portrait: boolean }) {
  const listeners = new Set<() => void>();
  const orientation = {
    matches: portrait,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) =>
      query.includes('standalone') ? { matches: standalone } : orientation,
    ),
  );
  return (next: boolean) => {
    orientation.matches = next;
    listeners.forEach((listener) => listener());
  };
}

describe('coverScreenWhenInstalledUpright', () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = BASE;
    document.head.appendChild(meta);
  });

  afterEach(() => {
    meta.remove();
    vi.unstubAllGlobals();
  });

  it('leaves the viewport alone in a browser tab', () => {
    mockMedia({ standalone: false, portrait: true });
    coverScreenWhenInstalledUpright();
    expect(meta.content).toBe(BASE);
  });

  it('covers the screen only while the installed app is upright', () => {
    const rotate = mockMedia({ standalone: true, portrait: true });
    coverScreenWhenInstalledUpright();
    expect(meta.content).toBe(`${BASE}, viewport-fit=cover`);

    rotate(false);
    expect(meta.content).toBe(BASE);

    rotate(true);
    expect(meta.content).toBe(`${BASE}, viewport-fit=cover`);
  });
});
