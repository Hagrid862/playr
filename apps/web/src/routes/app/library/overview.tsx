import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Outlet, createFileRoute, useLocation, useRouter } from '@tanstack/react-router';
import { SubHeader } from '@/components/app/SubHeader';
import { CompactSearch } from '@/components/search/CompactSearch';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';
import { LibraryNav } from '@/components/library/LibraryNav';

export const Route = createFileRoute('/app/library/overview')({
  component: OverviewLayout,
  staticData: {
    title: 'Overview',
    description: 'Library',
  },
});

function OverviewLayout() {
  usePersistentNavigation('overview', '/app/library/overview');
  const location = useLocation();
  const router = useRouter();

  const isIndex =
    location.pathname === '/app/library/overview' || location.pathname === '/app/library/overview/';
  const isCategoryIndex =
    location.pathname === '/app/library/overview/private' ||
    location.pathname === '/app/library/overview/private/' ||
    location.pathname === '/app/library/overview/community' ||
    location.pathname === '/app/library/overview/community/' ||
    location.pathname === '/app/library/overview/public' ||
    location.pathname === '/app/library/overview/public/';

  const getCategory = () => {
    const segment = location.pathname.split('/').filter(Boolean).pop();
    if (segment === 'private' || segment === 'community' || segment === 'public') {
      return segment;
    }
    return 'all';
  };

  const currentCategory = getCategory();

  const handleContentTypeChange = (contentType: string) => {
    if (contentType === currentCategory) {
      return;
    }

    if (contentType === 'all') {
      router.navigate({
        to: '/app/library/overview',
      });
    } else {
      router.navigate({
        to: `/app/library/overview/${contentType}`,
      });
    }
  };

  return (
    <div className="flex flex-col">
      <SubHeader
        title="Overview"
        showBackButton={!isIndex}
        search={<CompactSearch category="all" />}
      >
        {isIndex || isCategoryIndex ? (
          <Select value={currentCategory} onValueChange={handleContentTypeChange}>
            <SelectTrigger className="w-[150px] sm:w-[180px] h-7">
              <SelectValue placeholder="Select view" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                <SelectItem value="all">All Content</SelectItem>
                <SelectItem value="private">Private Library</SelectItem>
                <SelectItem value="community">Community Library</SelectItem>
                <SelectItem value="public">Public Library</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : null}
      </SubHeader>

      <LibraryNav />

      <div className="p-4 flex flex-col gap-4">
        <div className="flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
