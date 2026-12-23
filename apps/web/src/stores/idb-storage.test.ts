import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersistStorage } from 'zustand/middleware';

const mockGet = vi.fn().mockResolvedValue(null);
const mockPut = vi.fn();
const mockCommit = vi.fn();
const objectStore = { put: mockPut, transaction: { commit: mockCommit } };
const mockDel = vi.fn().mockResolvedValue(undefined);

vi.stubGlobal('indexedDB', {});
vi.mock('idb-keyval', () => ({
  get: (key: string) => mockGet(key),
  del: (key: string) => mockDel(key),
  createStore: () => (_mode: string, run: (s: typeof objectStore) => unknown) =>
    Promise.resolve(run(objectStore)),
  promisifyRequest: () => Promise.resolve(),
}));

describe('idb-storage', () => {
  let idbStorage: PersistStorage<unknown, unknown>;

  beforeEach(async () => {
    mockGet.mockClear();
    mockPut.mockClear();
    mockCommit.mockClear();
    mockDel.mockClear();
    vi.resetModules();
    const mod = await import('./idb-storage');
    const storage = mod.idbStorage;
    if (!storage) throw new Error('idbStorage not exported');
    idbStorage = storage;
  });

  it('getItem calls idb-keyval get and returns null when not found', async () => {
    mockGet.mockResolvedValue(null);

    const result = await idbStorage.getItem('auth-storage');

    expect(mockGet).toHaveBeenCalledWith('auth-storage');
    expect(result).toBeNull();
  });

  it('getItem returns parsed value when found', async () => {
    const stored = JSON.stringify({ foo: 'bar' });
    mockGet.mockResolvedValue(stored);

    const result = await idbStorage.getItem('auth-storage');

    expect(mockGet).toHaveBeenCalledWith('auth-storage');
    expect(result).toEqual({ foo: 'bar' });
  });

  it('setItem stores the stringified value', async () => {
    await idbStorage.setItem('auth-storage', { state: { user: null } });

    expect(mockPut).toHaveBeenCalledWith(expect.any(String), 'auth-storage');
    expect(JSON.parse(mockPut.mock.calls[0][0])).toEqual({ state: { user: null } });
  });

  // Waiting for the request to succeed first lets a reload discard the write
  it('setItem commits the write in the same task as the put', async () => {
    let committedWithPut = false;
    mockPut.mockImplementationOnce(() => {
      queueMicrotask(() => (committedWithPut = mockCommit.mock.calls.length === 1));
    });

    await idbStorage.setItem('auth-storage', { state: { isAuthenticated: true } });

    expect(committedWithPut).toBe(true);
  });

  it('removeItem calls idb-keyval del', async () => {
    await idbStorage.removeItem('auth-storage');

    expect(mockDel).toHaveBeenCalledWith('auth-storage');
  });
});

describe('idb-storage (fallback when indexedDB undefined)', () => {
  let idbStorage: PersistStorage<unknown, unknown>;

  beforeEach(async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.resetModules();
    const mod = await import('./idb-storage');
    const storage = mod.idbStorage;
    if (!storage) throw new Error('idbStorage not exported');
    idbStorage = storage;
  });

  it('getItem returns null when indexedDB is undefined', async () => {
    const result = await idbStorage.getItem('auth-storage');
    expect(result).toBeNull();
  });

  it('setItem is a no-op when indexedDB is undefined', async () => {
    await expect(idbStorage.setItem('auth-storage', { state: {} })).resolves.toBeUndefined();
  });

  it('removeItem is a no-op when indexedDB is undefined', async () => {
    await expect(idbStorage.removeItem('auth-storage')).resolves.toBeUndefined();
  });
});
