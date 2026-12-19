import { Outlet, createFileRoute } from '@tanstack/react-router';
import { SubHeader } from '@/components/app/SubHeader';
import { CompactSearch } from '@/components/search/CompactSearch';
import { LibraryNav } from '@/components/library/LibraryNav';

export const Route = createFileRoute('/app/library/overview')({
  component: OverviewLayout,
  staticData: {
    title: 'Overview',
    description: 'Library',
  },
});

function OverviewLayout() {
  return (
    <div className="flex flex-col">
      <SubHeader title="Overview" search={<CompactSearch category="all" />} />

      <LibraryNav />

      <div className="p-4 flex flex-col gap-4">
        <div className="flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
