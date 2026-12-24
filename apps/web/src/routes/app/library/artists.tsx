import { LibraryGate } from '@/components/library/LibraryGate';
import { Button } from '@/components/ui/button';
import { useLibraryStore } from '@/stores/library.store';
import { PlusIcon } from '@phosphor-icons/react';
import { Link, Outlet, createFileRoute, useLocation } from '@tanstack/react-router';
import { SubHeader } from '@/components/app/SubHeader.tsx';
import { LibraryNav } from '@/components/library/LibraryNav';
import { cn } from '@/lib/utils';
import { CompactSearch } from '@/components/search/CompactSearch.tsx';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';

export const Route = createFileRoute('/app/library/artists')({
  component: ArtistsLayout,
});

function ArtistsLayout() {
  usePersistentNavigation('artists', '/app/library/artists');
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const isIndex =
    segments.length === 3 &&
    segments[0] === 'app' &&
    segments[1] === 'library' &&
    segments[2] === 'artists';
  const isCreate = segments[3] === 'create';
  const isEdit = segments[segments.length - 1] === 'edit';
  const isAddContent = segments.includes('add-content');
  const isDetail =
    !isIndex &&
    !isCreate &&
    !isEdit &&
    !isAddContent &&
    segments[2] === 'artists' &&
    Boolean(segments[3]) &&
    segments[3] !== 'create' &&
    segments.length === 4;

  const artistId =
    segments[2] === 'artists' && segments[3] && segments[3] !== 'create'
      ? isEdit
        ? segments[segments.length - 2]
        : segments[3]
      : null;

  const artist = useLibraryStore((state) =>
    isDetail || isEdit || isAddContent ? state.privateArtists.find((a) => a.id === artistId) : null,
  );

  const title = isCreate
    ? 'New artist'
    : isEdit
      ? // Still loading, or missing: the page below says which.
        artist
        ? `Edit ${artist.name}`
        : 'Artist'
      : isAddContent
        ? 'New album'
        : isDetail
          ? (artist?.name ?? 'Artist')
          : 'Artists';

  return (
    <div className="flex flex-col gap-4">
      <SubHeader
        title={title}
        search={<CompactSearch category="artist" />}
        actions={
          isIndex && (
            <Button variant="outline" className="h-7" asChild>
              <Link to="/app/library/artists/create">
                <PlusIcon />
                New artist
              </Link>
            </Button>
          )
        }
        showBackButton={true}
      />
      {isIndex && <LibraryNav className="-mt-4 lg:hidden" />}
      {/* The edit page has its own gutter; cards and the detail page carry 8px of theirs. */}
      <div
        className={cn(
          'flex flex-col gap-4',
          (isIndex || isDetail) && 'max-lg:px-2',
          (isCreate || isAddContent) && 'max-lg:px-4',
          // Its own `mx-auto` would otherwise shrink it to the width of its text in this column.
          isEdit && 'max-lg:*:w-full',
        )}
      >
        <LibraryGate>
          <Outlet />
        </LibraryGate>
      </div>
    </div>
  );
}
