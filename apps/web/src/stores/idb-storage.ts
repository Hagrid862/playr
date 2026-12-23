import { createStore, del, get, promisifyRequest, type UseStore } from 'idb-keyval';
import { createJSONStorage } from 'zustand/middleware';

let store: UseStore | undefined;
/** The database `idb-keyval` uses by default, so `get` and `del` share its connection. */
const getStore = () => (store ??= createStore('keyval-store', 'keyval'));

/**
 * `commit()` hands the write to the browser at once. Left to itself the transaction commits only
 * after the page has handled the request's result, so a reload right after signing in could drop
 * the write and bring the user back signed out.
 */
function setAndCommit(name: string, value: string) {
  return getStore()('readwrite', (objectStore) => {
    objectStore.put(value, name);
    objectStore.transaction.commit();
    return promisifyRequest(objectStore.transaction);
  });
}

const storage =
  typeof indexedDB !== 'undefined'
    ? {
        getItem: async (name: string) => (await get(name, getStore())) ?? null,
        setItem: async (name: string, value: string) => await setAndCommit(name, value),
        removeItem: async (name: string) => await del(name, getStore()),
      }
    : {
        getItem: async () => null,
        setItem: async () => {},
        removeItem: async () => {},
      };

export const idbStorage = createJSONStorage(() => storage);
