import type { ZodUser } from '@repo/contracts';

/** Tabs tell each other which account they signed in to; `null` means signed out. */
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('playr-account');

export function announceAccount(user: ZodUser | null) {
  channel?.postMessage(user);
}

export function onAccountAnnounced(listener: (user: ZodUser | null) => void): () => void {
  const handle = (event: MessageEvent<ZodUser | null>) => listener(event.data);
  channel?.addEventListener('message', handle);
  return () => channel?.removeEventListener('message', handle);
}
