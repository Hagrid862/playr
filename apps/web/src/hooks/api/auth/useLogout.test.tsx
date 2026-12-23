import { onlineManager } from '@tanstack/react-query';
import { customRenderHook } from '@repo/testing/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logout } from './requests/logout';
import { useLogout } from './useLogout';

vi.mock('./requests/logout', () => ({ logout: vi.fn() }));

describe('useLogout', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  // A paused mutation never settles, so the caller would never clear the local session.
  it('settles while the browser is offline, so local state can be cleared', async () => {
    onlineManager.setOnline(false);
    vi.mocked(logout).mockRejectedValue(new TypeError('Failed to fetch'));
    const { result } = customRenderHook(() => useLogout());

    await expect(result.current.mutateAsync({})).rejects.toThrow('Failed to fetch');
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
