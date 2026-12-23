import { useBlocker } from '@tanstack/react-router';
import { act, renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAVE_DURING_IMPORT_MESSAGE, useImportStatus } from './useImportStatus';

vi.mock('@tanstack/react-router', () => ({ useBlocker: vi.fn() }));
vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));

/** What the router would get from the latest render. */
function guard() {
  const options = vi.mocked(useBlocker).mock.lastCall?.[0] as unknown as {
    shouldBlockFn: () => boolean;
    enableBeforeUnload: () => boolean;
  };
  return options;
}

describe('useImportStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has no status before an import starts', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.fail());

    expect(result.current.status).toBeNull();
  });

  it('tracks the cover and the upload separately', async () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: true, trackCount: 2 }));
    await act(() => result.current.sendCover(() => Promise.resolve()));
    act(() => result.current.setTracks({ phase: 'uploading', percent: 30 }));

    expect(result.current.status).toEqual({
      cover: 'done',
      tracks: { phase: 'uploading', count: 2, percent: 30 },
    });
  });

  it('has nothing to show when no file is sent', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: false, trackCount: 0 }));

    expect(result.current.status).toBeNull();
  });

  it('reports a failed cover without throwing, so the tracks can follow', async () => {
    const { result } = renderHook(() => useImportStatus());
    let uploaded: boolean | undefined;

    act(() => result.current.start({ hasCover: true, trackCount: 1 }));
    await act(async () => {
      uploaded = await result.current.sendCover(() => Promise.reject(new Error('down')));
    });

    expect(uploaded).toBe(false);
    expect(result.current.status?.cover).toBe('failed');
    expect(toast.warning).toHaveBeenCalledWith(
      "The cover couldn't be uploaded. You can add it from Edit album.",
      { description: undefined },
    );
  });

  it('marks an upload in flight as failed', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: false, trackCount: 1 }));
    act(() => result.current.setTracks({ phase: 'creating' }));
    act(() => result.current.fail());

    expect(result.current.status?.tracks.phase).toBe('failed');
  });

  it('shows no files waiting once the import stopped before sending them', async () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: true, trackCount: 12 }));
    await act(() => result.current.sendCover(() => Promise.reject(new Error('down'))));
    act(() => result.current.fail());

    expect(result.current.status).toBeNull();
  });

  it('asks before leaving while tracks are being created or uploaded', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { result } = renderHook(() => useImportStatus());

    expect(guard().enableBeforeUnload()).toBe(false);
    expect(guard().shouldBlockFn()).toBe(false);
    act(() => result.current.start({ hasCover: false, trackCount: 1 }));

    for (const progress of [{ phase: 'creating' }, { phase: 'uploading', percent: 50 }] as const) {
      act(() => result.current.setTracks(progress));
      expect(guard().enableBeforeUnload()).toBe(true);
      expect(guard().shouldBlockFn()).toBe(true);
    }
    expect(confirm).toHaveBeenCalledWith(LEAVE_DURING_IMPORT_MESSAGE);

    confirm.mockReturnValue(true);
    expect(guard().shouldBlockFn()).toBe(false);
  });

  it('redirects after an import only while the page is still open', () => {
    const { result, unmount } = renderHook(() => useImportStatus());
    const redirect = vi.fn();

    result.current.redirectIfStillHere(redirect);
    expect(redirect).toHaveBeenCalledOnce();

    unmount();
    result.current.redirectIfStillHere(redirect);
    expect(redirect).toHaveBeenCalledOnce();
  });

  it('stops guarding as soon as the import ends, before the next render', () => {
    const { result } = renderHook(() => useImportStatus());

    for (const end of [
      () => result.current.setTracks({ phase: 'done' }),
      () => result.current.fail(),
    ]) {
      act(() => result.current.start({ hasCover: false, trackCount: 1 }));
      act(() => result.current.setTracks({ phase: 'creating' }));
      const { enableBeforeUnload } = guard();
      act(() => {
        end();
        expect(enableBeforeUnload()).toBe(false);
      });
    }
  });
});
