import { Toaster } from '@/components/ui/sonner';
import { RouterProvider, createRouter } from '@tanstack/react-router';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

// Import the generated route tree
import { routeTree } from './routeTree.gen';

import './styles.css';

import { disconnectPlaybackSync } from '@/lib/playback/sync/playback-sync';
import { ApiError } from '@/lib/api-error';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';

import { TooltipProvider } from './components/ui/tooltip';
import { followOtherTabs, useAuthStore } from './stores/auth.store';
import { NotFound } from './components/app/NotFound';
import { ThemeProvider } from 'next-themes';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error.name === 'AbortError') return false;
        if (error instanceof ApiError && error.status === 401) return false;
        return failureCount < 3;
      },
    },
  },
  mutationCache: new MutationCache({
    onError: (error, _variables, _onMutateResult, mutation) => {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (mutation.meta?.handlesOwnError) return;
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('An unexpected error occurred');
      }
    },
  }),
});

// Create a new router instance
const router = createRouter({
  routeTree,
  context: {
    queryClient,
    auth: undefined!, // This will be set in the Provider if using a custom hook,
    // but for TanStack Router we usually pass it here updated by the store.
  },
  defaultNotFoundComponent: NotFound,
  defaultPreload: 'intent',
  scrollRestoration: true,
  defaultStructuralSharing: true,
  defaultPreloadStaleTime: 0,
});

useAuthStore.subscribe((auth, previous) => {
  if (auth.sessionVersion === previous.sessionVersion) return;
  disconnectPlaybackSync();
  queryClient.clear();
  router.clearCache();
});

followOtherTabs((user) => {
  // Messages and URLs may name the previous account's music.
  toast.dismiss();
  void router.navigate({ to: user ? '/app' : '/auth/login', replace: true });
});

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Render the app
const rootElement = document.getElementById('app');

function Root() {
  const auth = useAuthStore();
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  if (!hasHydrated) {
    return null;
  }

  return <RouterProvider key={auth.sessionVersion} router={router} context={{ auth }} />;
}

if (rootElement && !rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <TooltipProvider>
            <Root />
            {/* Outside Root so messages raised while the session is restored are not lost. */}
            <Toaster position="top-right" richColors closeButton />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
