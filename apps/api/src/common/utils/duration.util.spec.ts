import { describe, expect, it } from 'vitest';
import { parseDurationMs } from './duration.util';

describe('parseDurationMs', () => {
  it.each([
    ['15m', 900_000],
    ['7d', 604_800_000],
    ['1h', 3_600_000],
    ['500ms', 500],
    ['60', 60_000],
  ])('parses %s', (input, expected) => {
    expect(parseDurationMs(input)).toBe(expected);
  });

  it('rejects invalid input', () => {
    expect(() => parseDurationMs('abc')).toThrow('Invalid duration');
    expect(() => parseDurationMs('')).toThrow('Invalid duration');
  });
});
