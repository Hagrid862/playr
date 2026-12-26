import { LibraryGate } from '@/components/library/LibraryGate';
import { SubHeader } from '@/components/app/SubHeader';
import { LibraryNav } from '@/components/library/LibraryNav';
import { Outlet, createFileRoute } from '@tanstack/react-router';
import { CompactSearch } from '@/components/search/CompactSearch.tsx';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';

export const Route = createFileRoute('/app/library/songs')({
  component: SongsLayout,
});

function SongsLayout() {
  usePersistentNavigation('songs', '/app/library/songs');

  const title = 'Songs';

  return (
    <div className="flex flex-col h-full w-full">
      <SubHeader title={title} search={<CompactSearch category="track" />} showBackButton={true} />
      <LibraryNav className="lg:hidden" />
      <div className="flex-1 overflow-y-auto">
        <LibraryGate>
          <Outlet />
        </LibraryGate>
      </div>
    </div>
  );
}
