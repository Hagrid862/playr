import { LibraryGate } from '@/components/library/LibraryGate';
import { SubHeader } from '@/components/app/SubHeader';
import { LibraryNav } from '@/components/library/LibraryNav';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useLibraryStore } from '@/stores/library.store';
import { PlusIcon } from '@phosphor-icons/react';
import { Link, Outlet, createFileRoute, useLocation } from '@tanstack/react-router';
import { CompactSearch } from '@/components/search/CompactSearch.tsx';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';

export const Route = createFileRoute('/app/library/albums')({
  component: AlbumLayout,
});

function AlbumLayout() {
  usePersistentNavigation('albums', '/app/library/albums');
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  const isIndex =
    location.pathname === '/app/library/albums' || location.pathname === '/app/library/albums/';
  const isCreate = segments.includes('create');
  const isEdit = segments.includes('edit');
  const isAddContent = segments.includes('add-content');
  const isDetail = segments.length >= 4 && !isCreate && !isEdit && !isAddContent;

  const albumId = segments.length >= 4 ? segments[3] : null;

  const album = useLibraryStore((state) =>
    albumId ? state.privateAlbums.find((a) => a.id === albumId) : null,
  );

  const isTrackEdit = isEdit && segments.includes('songs');

  const title = isCreate
    ? 'New album'
    : isTrackEdit
      ? 'Edit song'
      : isEdit
        ? // Still loading, or missing: the page below says which.
          album
          ? `Edit ${album.name}`
          : 'Album'
        : isAddContent
          ? 'Add songs'
          : isDetail
            ? (album?.name ?? 'Album')
            : 'Albums';

  return (
    <div className="flex flex-col h-full w-full">
      <SubHeader
        title={title}
        search={<CompactSearch category="album" />}
        showBackButton={true}
        actions={
          <>
            {isIndex && (
              <Button variant="outline" className="h-7" asChild>
                <Link to="/app/library/albums/create">
                  <PlusIcon size={12} className="mr-1" />
                  New album
                </Link>
              </Button>
            )}
            {album?.visibility === 'private' && isDetail && albumId && (
              // Phones get the icon alone, so a long album title keeps its room beside it.
              <Button variant="outline" className="h-7 max-sm:w-11 max-sm:px-0" asChild>
                <Link to="/app/library/albums/$id/add-content" params={{ id: albumId }}>
                  <PlusIcon size={12} className="sm:mr-1 max-sm:size-4" />
                  <span className="max-sm:sr-only">Add songs</span>
                </Link>
              </Button>
            )}
          </>
        }
      />
      {isIndex && <LibraryNav className="lg:hidden" />}
      {/* The detail page has its own gutter; the list's cards carry 8px of theirs. */}
      <div
        className={cn(
          'flex-1 overflow-y-auto',
          !isDetail && (isIndex ? 'max-lg:px-2' : 'max-lg:px-4'),
        )}
      >
        <LibraryGate>
          <Outlet />
        </LibraryGate>
      </div>
    </div>
  );
}
