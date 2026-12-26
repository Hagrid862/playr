import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { NewPlaylistNameInput } from '@/components/playlists/NewPlaylistNameInput';
import { ApiError } from '@/lib/api-error';
import { pluralize } from '@/lib/display-format';
import { FavoritesPlaylistCover } from '@/components/playlists/FavoritesPlaylistCover';
import {
  useAddPlaylistAlbum,
  useCreateLibraryPlaylist,
  useLibraryPlaylists,
} from '@/hooks/api/library-playlists';
import { closeParentMenu } from './closeParentMenu';
import { PlaylistSystemRole } from '@repo/contracts';
import { ListPlusIcon, PlaylistIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';

export function AddAlbumToPlaylistDropdownSubmenu({ albumId }: { albumId: string }) {
  const { data } = useLibraryPlaylists();
  const items = data?.data?.items ?? [];
  const { mutateAsync: addAlbum, isPending: isAdding } = useAddPlaylistAlbum();
  const { mutateAsync: createPlaylist, isPending: isCreating } = useCreateLibraryPlaylist();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const toastAdded = (addedCount: number, trackCount: number) => {
    if (addedCount === 0) {
      toast.success('All tracks from this album were already in the playlist');
    } else if (addedCount === trackCount) {
      toast.success('Added album to playlist');
    } else {
      toast.success(
        `Added ${pluralize(addedCount, 'song')}; ${trackCount - addedCount} already in the playlist`,
      );
    }
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setNameError(null);
    closeParentMenu();
  };

  const handleAdd = async (playlistId: string) => {
    try {
      const res = await addAlbum({ playlistId, body: { albumId } });
      const { addedCount, trackCount } = res.data;
      toastAdded(addedCount, trackCount);
    } catch (e) {
      console.error(e);
      toast.error('Could not add album to playlist');
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) {
      setNameError('Enter a playlist name');
      return;
    }
    try {
      const res = await createPlaylist({ name });
      const playlistId = res.data.id;
      const addRes = await addAlbum({ playlistId, body: { albumId } });
      closeDialog();
      setNewName('');
      const { addedCount, trackCount } = addRes.data;
      if (addedCount === 0) {
        toast.success('Playlist created. All tracks from this album were already in the playlist.');
      } else if (addedCount === trackCount) {
        toast.success('Playlist created and album added');
      } else {
        toast.success(`Playlist created — added ${addedCount} of ${pluralize(trackCount, 'song')}`);
      }
    } catch (e) {
      console.error(e);
      if (e instanceof ApiError && e.status === 409) {
        setNameError(e.message);
        return;
      }
      toast.error('Could not create playlist');
    }
  };

  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger className="gap-2">
          <PlaylistIcon size={16} />
          Add to playlist
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-52">
          {items.map((p) => (
            <DropdownMenuItem
              key={p.id}
              className="gap-2"
              disabled={isAdding}
              onClick={() => void handleAdd(p.id)}
            >
              {p.systemRole === PlaylistSystemRole.favorites ? (
                <span className="flex size-6 shrink-0 overflow-hidden rounded-md">
                  <FavoritesPlaylistCover />
                </span>
              ) : p.cover?.url ? (
                <img src={p.cover.url} alt="" className="size-6 shrink-0 rounded-md object-cover" />
              ) : (
                <PlaylistIcon className="size-6 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate">{p.name}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="gap-2"
            // The dialog lives inside this menu, so closing the menu would take it away.
            onSelect={(event) => {
              event.preventDefault();
              setDialogOpen(true);
            }}
          >
            <ListPlusIcon size={16} />
            New playlist…
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => (open ? setDialogOpen(true) : closeDialog())}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New playlist</DialogTitle>
          </DialogHeader>
          <NewPlaylistNameInput
            value={newName}
            error={nameError}
            onChange={(value) => {
              setNewName(value);
              setNameError(null);
            }}
            onSubmit={() => {
              if (!isCreating && !isAdding) void handleCreate();
            }}
          />
          <DialogFooter>
            <Button variant="outline" className="pointer-coarse:h-11" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              className="pointer-coarse:h-11"
              disabled={isCreating || isAdding}
              onClick={() => void handleCreate()}
            >
              Create & add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
