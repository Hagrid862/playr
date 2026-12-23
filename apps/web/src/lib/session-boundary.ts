let session = new AbortController();

export function getSessionSignal(): AbortSignal {
  return session.signal;
}

export function endSession() {
  const previous = session;
  session = new AbortController();
  previous.abort();
}

export function rememberNavigationOwner(userId: string | null) {
  try {
    const ownerKey = 'playr_navigation_owner';
    if (userId && sessionStorage.getItem(ownerKey) === userId) return;

    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith('last_visited_') && key.endsWith('_route')) {
        sessionStorage.removeItem(key);
      }
    }

    if (userId) sessionStorage.setItem(ownerKey, userId);
    else sessionStorage.removeItem(ownerKey);
  } catch {
    // Browsers can disable access to sessionStorage.
  }
}
