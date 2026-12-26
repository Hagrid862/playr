import { useAuthStore } from '@/stores/auth.store';
import { useEffect } from 'react';

function read(key: string): Record<string, unknown> {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    return typeof stored === 'object' && stored !== null ? (stored as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: object) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Browsers can disable access to sessionStorage; the URL still holds the choice.
  }
}

/**
 * The sort and filters of a library list. The URL holds them, so they survive a reload and going
 * back. Links in the menus carry no search, so the last choice is also remembered for the tab and
 * put back into the URL.
 */
export function useLibraryListSearch<T extends object>({
  list,
  search,
  validate,
  onSearchChange,
}: {
  list: 'albums' | 'artists' | 'songs';
  search: T;
  validate: (raw: Record<string, unknown>) => T;
  /** Replaces the URL's search. */
  onSearchChange: (next: T) => void;
}): [T, (next: T) => void] {
  const userId = useAuthStore((state) => state.user?.id);
  // Filters name artists and genres of one account, so each account has its own.
  const key = `playr_library_list:${userId ?? ''}:${list}`;
  const inUrl = Object.values(search).some((value) => value !== undefined);
  const current = inUrl ? search : validate(read(key));
  const serialized = JSON.stringify(current);

  useEffect(() => {
    write(key, JSON.parse(serialized) as object);
    if (!inUrl && serialized !== '{}') onSearchChange(JSON.parse(serialized) as T);
    // `onSearchChange` is a new function on every render of the route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, serialized, inUrl]);

  const setSearch = (next: T) => {
    const cleaned = Object.fromEntries(
      Object.entries(next).filter(([, value]) => value !== undefined),
    ) as T;
    write(key, cleaned);
    onSearchChange(cleaned);
  };

  return [current, setSearch];
}
