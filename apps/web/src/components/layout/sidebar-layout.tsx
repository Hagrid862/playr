import { AppSidebar } from '@/components/app/Sidebar';
import { MobileBottomNav } from '@/components/app/MobileBottomNav';
import { PlayerFullPage } from '@/components/app/player/PlayerFullPage';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useIsMounted } from '@/hooks/use-is-mounted';
import { useMediaQuery } from '@/hooks/use-media-query';
import { LARGE_SCREEN_QUERY, PHONE_QUERY, QUEUE_COLUMN_QUERY } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { Lyrics } from '../app/Lyrics';
import { AppPlayer } from '../app/Player';
import { Queue } from '../app/Queue';

// Breakpoints for responsive sidebar behavior:
// Mobile (≤640px): sidebar hidden, bottom nav visible, fixed player bar
// Medium (641-1199px): sidebar locked collapsed (icon-only), floating player bar
// Large (>=1200px): sidebar expandable/collapsible, full desktop player
function QueueLyricsView() {
  const { sidebarView } = usePlayerStore();

  if (sidebarView === 'lyrics') return <Lyrics />;
  return <Queue />;
}

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const { isQueueOpen, setQueueOpen, isPlayerExpanded, sidebarView } = usePlayerStore();
  const isDesktop = useMediaQuery(QUEUE_COLUMN_QUERY);
  const isMobile = useMediaQuery(PHONE_QUERY);
  const isLarge = useMediaQuery(LARGE_SCREEN_QUERY);
  const isShortLandscape = useMediaQuery('(max-height: 500px) and (orientation: landscape)');
  const mounted = useIsMounted();

  // On large screens, sidebar state is uncontrolled (user can toggle).
  // On medium screens, sidebar is forced collapsed (open=false, no toggle).
  // On mobile, the AppSidebar is not rendered.
  const sidebarOpen = isLarge ? undefined : false;

  return (
    <SidebarProvider open={sidebarOpen}>
      {!isMobile && <AppSidebar />}
      <div className="flex h-dvh w-full relative overflow-hidden">
        {/* Main Content Area */}
        <div
          className={cn(
            'flex-1 flex flex-col relative min-w-0 transition-all duration-500 ease-apple lg:mt-2',
            isDesktop ? 'mr-2' : '',
          )}
        >
          <div className="mx-auto flex h-full w-full max-w-480 flex-col relative">
            {/* Covered by the full player, so out of reach of keyboard and screen readers */}
            <div
              className="flex min-h-0 min-w-0 flex-1 overflow-y-auto w-full pb-36 md:pb-0"
              inert={isPlayerExpanded}
            >
              {/* Below lg every page brings its own 16px gutter, so this one would double it. */}
              <main className="flex h-full min-h-0 w-full flex-col lg:px-4">{children}</main>
            </div>
            {/* Lives here, not in the page, so it is as tall as the screen and not as the page */}
            <PlayerFullPage />
            {/* Hides the page in the slivers around and under the floating player. */}
            {!isLarge && (
              <div
                aria-hidden
                data-testid="player-scrim"
                className={cn(
                  'pointer-events-none inset-x-0 bottom-0 z-[25] bg-linear-to-t from-background from-70% to-transparent',
                  isMobile ? 'fixed h-36' : 'absolute h-22',
                )}
              />
            )}
            {/* Player Bar — floating rounded on mobile/medium, inline on large desktop.
                z-40, like the bottom navigation: above the page, below dialogs, menus and popovers. */}
            <div
              data-testid="player-bar"
              className={cn(
                'flex items-center justify-center',
                isMobile &&
                  'fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] left-3 right-3 h-16 bg-surface rounded-lg border border-foreground/10 shadow-xl shadow-black/30 z-40',
                isMobile && isPlayerExpanded && 'invisible',
                !isMobile &&
                  !isLarge &&
                  'absolute bottom-2 left-3 right-3 h-16 bg-surface rounded-lg border border-foreground/10 shadow-xl shadow-black/30 z-40',
                !isMobile && !isLarge && isPlayerExpanded && 'invisible',
                isLarge &&
                  'absolute bottom-2 left-0 right-0 h-16 py-1 px-2 max-w-[calc(100vw-2rem)] min-[800px]:max-w-250 mx-auto z-30',
              )}
            >
              <AppPlayer />
            </div>
          </div>
        </div>

        {/* Desktop Queue Sidebar / Mobile Queue Sheet */}
        {mounted && (
          <>
            {isDesktop ? (
              <div
                className={cn(
                  'bg-surface transition-all duration-500 ease-apple flex flex-col shadow-2xl overflow-hidden my-2 rounded-xl origin-right',
                  isQueueOpen
                    ? 'w-[360px] mr-2 border border-foreground/10 opacity-100 blur-0'
                    : 'w-0 mr-0 border-none opacity-50 blur-xs',
                )}
                style={{ height: 'calc(100vh - 1rem)' }}
              >
                <div className="w-[360px] h-full relative overflow-hidden">
                  <QueueLyricsView />
                </div>
              </div>
            ) : (
              <Sheet open={isQueueOpen} onOpenChange={setQueueOpen}>
                <SheetContent
                  side="right"
                  showCloseButton={false}
                  aria-describedby={undefined}
                  className={cn(
                    'w-full sm:w-[360px] p-0 bg-surface border-l border-foreground/10 text-foreground z-[70]',
                    // Full screen on phones, held either way
                    (isMobile || isShortLandscape) &&
                      'data-[side=right]:w-full data-[side=right]:sm:max-w-none',
                  )}
                >
                  <SheetTitle className="sr-only">
                    {sidebarView === 'lyrics' ? 'Lyrics' : 'Queue'}
                  </SheetTitle>
                  <div className="w-full h-full relative overflow-hidden">
                    <QueueLyricsView />
                  </div>
                </SheetContent>
              </Sheet>
            )}
          </>
        )}

        {/* Mobile Bottom Navigation — hidden when full-page player is open */}
        {isMobile && !isPlayerExpanded && <MobileBottomNav />}
      </div>
    </SidebarProvider>
  );
}
