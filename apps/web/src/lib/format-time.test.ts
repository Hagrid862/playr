import { describe, expect, it } from 'vitest';
import { formatDate, formatDuration, formatTimeLeft } from './format-time';

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [65.9, '1:05'],
    [4500, '75:00'],
    [-3, '0:00'],
    [Number.NaN, '0:00'],
  ])('formats %s as %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('formatTimeLeft', () => {
  it('shows the remaining time', () => {
    expect(formatTimeLeft(30, 90)).toBe('-1:00');
  });

  it('never goes below zero', () => {
    expect(formatTimeLeft(100, 90)).toBe('-0:00');
  });

  it('shows a placeholder for an unknown length', () => {
    expect(formatTimeLeft(10, 0)).toBe('--:--');
    expect(formatTimeLeft(10, Number.NaN)).toBe('--:--');
  });
});

describe('formatDate', () => {
  it('formats dates and date strings', () => {
    expect(formatDate(new Date(2026, 2, 5))).toBe('Mar 5, 2026');
    expect(formatDate('2026-03-05T12:00:00')).toBe('Mar 5, 2026');
  });

  it('returns null for missing or invalid input', () => {
    expect(formatDate(undefined)).toBeNull();
    expect(formatDate(null)).toBeNull();
    expect(formatDate('nope')).toBeNull();
  });
});
