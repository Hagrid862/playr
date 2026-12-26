import { validateAlbumsSearch, type AlbumsListSearch } from '@/lib/library/listSearch';
import { useAuthStore } from '@/stores/auth.store';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLibraryListSearch } from './useLibraryListSearch';

const signIn = (id: string) => useAuthStore.setState({ user: { id } as never });

function renderSearch(search: AlbumsListSearch) {
  const onSearchChange = vi.fn();
  const view = renderHook(
    (props: { search: AlbumsListSearch }) =>
      useLibraryListSearch({
        list: 'albums',
        search: props.search,
        validate: validateAlbumsSearch,
        onSearchChange,
      }),
    { initialProps: { search } },
  );
  return { ...view, onSearchChange };
}

describe('useLibraryListSearch', () => {
  beforeEach(() => {
    sessionStorage.clear();
    signIn('user-1');
  });

  it('puts the last choice back into a URL without one', () => {
    renderSearch({ sort: 'name', order: 'asc' }).unmount();

    const { result, onSearchChange } = renderSearch({});

    expect(result.current[0]).toEqual({ sort: 'name', order: 'asc' });
    expect(onSearchChange).toHaveBeenCalledWith({ sort: 'name', order: 'asc' });
  });

  it('lets the URL win over what was remembered', () => {
    renderSearch({ genre: 'old' }).unmount();

    const { result, onSearchChange } = renderSearch({ genre: 'new' });

    expect(result.current[0]).toEqual({ genre: 'new' });
    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it('forgets a cleared choice', () => {
    const first = renderSearch({ genre: 'g' });
    act(() => first.result.current[1]({ genre: undefined }));
    expect(first.onSearchChange).toHaveBeenLastCalledWith({});
    first.unmount();

    expect(renderSearch({}).result.current[0]).toEqual({});
  });

  it('keeps each account’s choice apart', () => {
    renderSearch({ artist: 'artist-of-user-1' }).unmount();
    signIn('user-2');

    expect(renderSearch({}).result.current[0]).toEqual({});
  });
});
