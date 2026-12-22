import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useImportStatus } from './useImportStatus';

describe('useImportStatus', () => {
  it('has no status before an import starts', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.setCover('done'));
    act(() => result.current.fail());

    expect(result.current.status).toBeNull();
  });

  it('tracks the cover and the upload separately', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: true, trackCount: 2 }));
    act(() => result.current.setCover('done'));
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

  it('drops the status when the import stopped before sending a file', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: true, trackCount: 1 }));
    act(() => result.current.fail());

    expect(result.current.status).toBeNull();
  });

  it('fails only the step that was in flight', () => {
    const { result } = renderHook(() => useImportStatus());

    act(() => result.current.start({ hasCover: true, trackCount: 1 }));
    act(() => result.current.setCover('uploading'));
    act(() => result.current.fail());

    expect(result.current.status?.cover).toBe('failed');
    expect(result.current.status?.tracks.phase).toBe('pending');

    act(() => result.current.setTracks({ phase: 'creating' }));
    act(() => result.current.fail());

    expect(result.current.status?.tracks.phase).toBe('failed');
  });
});
