import { PlaybackSync } from '@/components/app/PlaybackSync';
import { SidebarLayout } from '@/components/layout/sidebar-layout';
import { MobileSearchOverlay } from '@/components/search/MobileSearchOverlay';
import { Outlet, createFileRoute, useLocation } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import { PageHeader } from '@/components/app/PageHeader.tsx';
import { useClosePlayerOnNavigation } from '@/hooks/use-close-player-on-navigation';

import { useAuthStore } from '@/stores/auth.store';
import { useLibrary } from '@/hooks/api/library/useLibrary';
import { GuestOverlay } from '@/components/app/GuestOverlay';

export const Route = createFileRoute('/app')({
  component: AppLayout,
});

function AppLayout() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  useLibrary(isAuthenticated);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  // The search page has its own field on phones, instead of the header button.
  const isSearchPage = useLocation({
    select: (location) => location.pathname.replace(/\/$/, '') === '/app/search',
  });

  const handleMobileSearchToggle = useCallback(() => {
    // Mounts the field during the tap, so that it can take focus and open the keyboard.
    flushSync(() => setMobileSearchExpanded((prev) => !prev));
  }, []);

  const handleMobileSearchClose = useCallback(() => {
    setMobileSearchExpanded(false);
  }, []);

  useClosePlayerOnNavigation({ isOpen: mobileSearchExpanded, close: handleMobileSearchClose });

  return (
    <SidebarLayout>
      <div className="flex flex-col h-full w-full">
        {!isAuthenticated && <GuestOverlay />}
        <PageHeader
          hideMobileSearch={isSearchPage}
          mobileSearchExpanded={mobileSearchExpanded}
          onMobileSearchToggle={handleMobileSearchToggle}
        />
        <div className="flex-1 relative">
          <MobileSearchOverlay isOpen={mobileSearchExpanded} onClose={handleMobileSearchClose} />
          {/* Not a scroll container: the page scrolls in the sidebar layout, and `sticky` needs that. */}
          <div className="overflow-x-clip h-full">
            {/* Reserve space for player bar and bottom nav, plus extra "scroll further" room
                Mobile: Player (4rem) + Nav (3.5rem) + extra = 12rem (pb-48)
                Desktop: Player (4.5rem) + extra = 10rem (pb-40) */}
            <div className="min-h-full pb-48 md:pb-40">
              <PlaybackSync />
              {/* Guests get only the shell behind GuestOverlay: a page would request data that
                  answers 401 and show the error through the overlay. */}
              {isAuthenticated && <Outlet />}
            </div>
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
}
