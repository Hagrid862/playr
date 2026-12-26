import { Button } from '@/components/ui/button';
import {
  PlaylistEditDraftProvider,
  usePlaylistEditDraft,
} from '@/components/playlists/playlist-edit-draft.context';
import { Outlet, createFileRoute, useLocation, Link } from '@tanstack/react-router';
import { SubHeader } from '@/components/app/SubHeader.tsx';
import { PlusIcon } from '@phosphor-icons/react';
import { CompactSearch } from '@/components/search/CompactSearch.tsx';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';
import { LibraryGate } from '@/components/library/LibraryGate';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/app/playlists')({
  component: PlaylistsLayout,
  staticData: {
    title: 'Playlists',
    description: 'Library',
  },
});

const addPlaylistButton = (
  <Button variant="outline" className="h-7" asChild>
    <Link to="/app/playlists/create">
      <PlusIcon />
      New playlist
    </Link>
  </Button>
);

function PlaylistsEditActions() {
  const { cancel, save, isDirty, isSaving, loadError } = usePlaylistEditDraft();

  // Nothing to save or cancel when there is no playlist; the error screen offers the way back.
  if (loadError) return null;

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={isSaving}
        onClick={cancel}
        className="pointer-coarse:h-11"
      >
        Cancel
      </Button>
      <Button
        type="button"
        disabled={!isDirty || isSaving}
        onClick={() => void save()}
        className="pointer-coarse:h-11"
      >
        {isSaving ? 'Saving…' : 'Save'}
      </Button>
    </div>
  );
}

function PlaylistsLayout() {
  usePersistentNavigation('playlists', '/app/playlists');
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const isIndex = segments.join('/') === 'app/playlists';
  const isCreate = segments.includes('create');
  const isEdit = segments.includes('edit');
  const playlistId =
    segments.length >= 3 && segments[0] === 'app' && segments[1] === 'playlists' && !isCreate
      ? segments[2]
      : null;

  if (isEdit && playlistId) {
    return (
      <div className="flex flex-col gap-4 py-4 px-2 lg:px-4">
        <PlaylistEditDraftProvider key={playlistId} playlistId={playlistId}>
          <div className="flex justify-end mb-4 max-lg:px-2">
            <PlaylistsEditActions />
          </div>
          <div className="flex-1">
            <Outlet />
          </div>
        </PlaylistEditDraftProvider>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SubHeader
        title={isCreate ? 'New playlist' : 'Playlists'}
        search={<CompactSearch category="playlist" />}
        actions={isIndex && addPlaylistButton}
        showBackButton={!isIndex}
      />
      {/* Cards carry 8px of gutter and the form 12px; the playlist page has all of its own. */}
      <div
        className={cn('flex flex-col gap-4', isIndex && 'max-lg:px-2', isCreate && 'max-sm:px-1')}
      >
        <LibraryGate>
          <Outlet />
        </LibraryGate>
      </div>
    </div>
  );
}
