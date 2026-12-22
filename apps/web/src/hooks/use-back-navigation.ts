import { useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';
import { getParentPath } from '@/lib/parent-path';

/**
 * Goes back in the in-app history. When the page was opened directly (no history
 * to return to), navigates one level up instead of leaving the app.
 */
export function useBackNavigation() {
  const router = useRouter();

  return useCallback(() => {
    if (router.history.canGoBack()) {
      router.history.back();
      return;
    }
    void router.navigate({ to: getParentPath(router.state.location.pathname), replace: true });
  }, [router]);
}
