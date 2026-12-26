import { TanStackDevtools } from '@tanstack/react-devtools';
import {
  Outlet,
  createRootRouteWithContext,
  ScrollRestoration,
  useRouter,
} from '@tanstack/react-router';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';

import { AuthState } from '@/stores/auth.store';
import { QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { DocumentMeta } from '@/components/app/DocumentMeta';

interface MyRouterContext {
  queryClient: QueryClient;
  auth: AuthState;
}

/**
 * Starts every newly opened page at the top; Back and Forward keep the restored position.
 * It waits for the page to render because scroll restoration runs then too, and copies the
 * offset of the previous page's scroll container onto the new one.
 */
function ScrollToTop() {
  const router = useRouter();
  const actionRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribeHistory = router.history.subscribe(({ action }) => {
      actionRef.current = action.type;
    });
    const unsubscribeRendered = router.subscribe('onRendered', ({ pathChanged }) => {
      const action = actionRef.current;
      if (!pathChanged || action === 'BACK' || action === 'FORWARD' || action === 'GO') return;
      window.scrollTo(0, 0);
      // The page scrolls inside SidebarLayout, not in the window.
      document.querySelectorAll('.overflow-y-auto').forEach((el) => {
        el.scrollTop = 0;
      });
    });
    return () => {
      unsubscribeHistory();
      unsubscribeRendered();
    };
  }, [router]);

  return null;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  component: () => (
    <>
      <ScrollRestoration />
      <ScrollToTop />
      <DocumentMeta />
      <Outlet />
      <TanStackDevtools
        config={{
          position: 'bottom-right',
        }}
        plugins={[
          {
            name: 'Tanstack Router',
            render: <TanStackRouterDevtoolsPanel />,
          },
        ]}
      />
    </>
  ),
});
