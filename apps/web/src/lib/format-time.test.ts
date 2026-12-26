import { describe, expect, it } from 'vitest';
import { formatDate, formatDuration, formatTimeLeft, releaseYear } from './format-time';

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

describe('releaseYear', () => {
  // 1 January 2024 as entered east of, at and west of Greenwich.
  it.each(['2023-12-31T23:00:00.000Z', '2024-01-01T00:00:00.000Z', '2024-01-01T11:00:00.000Z'])(
    'reads %s as 2024',
    (value) => {
      expect(releaseYear(value)).toBe('2024');
    },
  );

  it('keeps 31 December in its own year', () => {
    expect(releaseYear('2024-12-30T23:00:00.000Z')).toBe('2024');
  });

  it('returns null without a date', () => {
    expect(releaseYear(null)).toBeNull();
    expect(releaseYear('nonsense')).toBeNull();
  });
});
