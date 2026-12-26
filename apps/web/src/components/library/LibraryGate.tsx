import { HomeCreateLibrary } from '@/components/app/home/HomeCreateLibrary';
import { ListSkeleton } from '@/components/app/LoadingSkeletons';
import { useLibraryStatus } from '@/hooks/api/library/useLibraryStatus';
import { ApiError } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';
import { useRef, type ReactNode } from 'react';

/**
 * Stands in for a library screen while the account has no library: its requests would only fail.
 */
export function LibraryGate({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { library, error } = useLibraryStatus(isAuthenticated);
  const focusRef = useRef<HTMLSpanElement>(null);

  // Guests only see these screens behind the sign-in overlay.
  if (!isAuthenticated) return children;

  // Paused means offline: the screen's own handling takes over.
  if (library.isPending && !error && !library.isPaused) {
    return <ListSkeleton label="Loading your library…" />;
  }

  const isMissing = !library.data && error instanceof ApiError && error.status === 404;

  return (
    <>
      {/* Takes the focus when the pressed button goes away with the panel. */}
      <span ref={focusRef} tabIndex={-1} className="sr-only" />
      {isMissing ? <HomeCreateLibrary onCreate={() => focusRef.current?.focus()} /> : children}
    </>
  );
}
