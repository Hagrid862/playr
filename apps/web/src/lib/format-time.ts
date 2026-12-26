import { format, isValid } from 'date-fns';

/** Playback position or track length as `m:ss`. */
export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
}

/** Remaining time as `-m:ss`, or a placeholder while the length is unknown. */
export function formatTimeLeft(time: number, total: number): string {
  if (!Number.isFinite(time) || !Number.isFinite(total) || total <= 0) return '--:--';
  return `-${formatDuration(total - time)}`;
}

/** The single user-facing date format, e.g. `Mar 5, 2026`. Returns null for missing or bad input. */
export function formatDate(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return isValid(date) ? format(date, 'MMM d, yyyy') : null;
}

/** Length of a whole album, e.g. `45 min` or `1 h 12 min`. Null when nothing is known. */
export function formatTotalDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/**
 * Release year. A release date is midnight where it was entered (from a file tag or the date
 * picker), which in UTC can be the evening before, so it is rounded to the nearest day.
 */
export function releaseYear(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return isValid(date) ? String(new Date(date.getTime() + HALF_DAY_MS).getUTCFullYear()) : null;
}
