import { Button } from '@/components/ui/button';
import {
  PlaylistEditDraftProvider,
  usePlaylistEditDraft,
} from '@/components/playlists/playlist-edit-draft.context';
import { Outlet, createFileRoute, useLocation, useMatch, Link } from '@tanstack/react-router';
import { SubHeader } from '@/components/app/SubHeader.tsx';
import { PlusIcon } from '@phosphor-icons/react';
import { CompactSearch } from '@/components/search/CompactSearch.tsx';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';
import { FormActions } from '@/components/form/FormActions';
import { useState } from 'react';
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
  <Button variant="outline" className="h-7 pointer-coarse:h-11" asChild>
    <Link to="/app/playlists/create">
      <PlusIcon />
      New playlist
    </Link>
  </Button>
);

function PlaylistsEditActions() {
  const { cancel, save, isDirty, isSaving, loadError } = usePlaylistEditDraft();
  const [savedNothing, setSavedNothing] = useState(false);

  // Nothing to save or cancel when there is no playlist; the error screen offers the way back.
  if (loadError) return null;

  return (
    // Stays in view, so a long playlist can be saved from anywhere on it. The same footer as the
    // other forms; the offsets keep it above the player bar. The strip below covers the rows that
    // would otherwise scroll past under it, around the floating player.
    <div
      data-testid="playlist-edit-actions"
      className="sticky bottom-0 z-20 flex flex-col gap-2 bg-background pb-2 max-lg:px-2 md:bottom-20 md:after:absolute md:after:inset-x-0 md:after:top-full md:after:h-20 md:after:bg-background"
    >
      <FormActions singleRow>
        <Button type="button" variant="secondary" disabled={isSaving} onClick={cancel}>
          Cancel
        </Button>
        <Button
          type="button"
          disabled={isSaving}
          onClick={() => {
            // Enabled even so: pressing it says why nothing happens.
            if (!isDirty) setSavedNothing(true);
            else void save();
          }}
        >
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
      </FormActions>
      {savedNothing && !isDirty && (
        <p role="status" className="text-center text-sm text-muted-foreground sm:text-right">
          Nothing to save yet. Change the name, cover or songs first.
        </p>
      )}
    </div>
  );
}

function PlaylistsLayout() {
  usePersistentNavigation('playlists', '/app/playlists');
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const isIndex = segments.join('/') === 'app/playlists';
  const isCreate = segments.includes('create');
  // From the matched route, not the address: the address changes first, while the outlet still
  // shows the editor, which cannot render without its draft.
  const editMatch = useMatch({ from: '/app/playlists/$playlistId/edit', shouldThrow: false });
  const playlistId = editMatch?.params.playlistId;

  if (playlistId) {
    return (
      <div className="flex flex-col gap-4 py-4 px-2 lg:px-4">
        <PlaylistEditDraftProvider key={playlistId} playlistId={playlistId}>
          <div className="flex-1">
            <Outlet />
          </div>
          <PlaylistsEditActions />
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
