import { customRender } from '@repo/testing/web';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AddAlbumToPlaylistDropdownSubmenu } from './AddAlbumToPlaylistDropdownSubmenu';
import { AddAlbumToPlaylistSubmenu } from './AddAlbumToPlaylistSubmenu';
import { AddToPlaylistSubmenu } from './AddToPlaylistSubmenu';

const { createPlaylist } = vi.hoisted(() => ({
  createPlaylist: vi.fn(async () => ({ data: { id: 'playlist-1' } })),
}));

vi.mock('@/hooks/api/library-playlists', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });
  return {
    useLibraryPlaylists: () => ({ data: { data: { items: [] } } }),
    useAddPlaylistTrack: mutation,
    useAddPlaylistAlbum: mutation,
    useCreateLibraryPlaylist: () => ({ mutateAsync: createPlaylist, isPending: false }),
  };
});

async function expectDialogFromSubmenu() {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const trigger = screen.getByRole('menuitem', { name: 'Add to playlist' });
  trigger.focus();
  await user.keyboard('{ArrowRight}');
  await user.click(await screen.findByRole('menuitem', { name: 'New playlist…' }));

  expect(await screen.findByRole('dialog')).toContainElement(
    screen.getByPlaceholderText('Playlist name'),
  );

  await user.click(screen.getByRole('button', { name: 'Cancel' }));

  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

// The dialog lives inside the menu: closing the menu would take it away.
describe('New playlist from a menu', () => {
  it.each([
    ['a track', <AddToPlaylistSubmenu key="submenu" trackId="track-1" />],
    ['an album', <AddAlbumToPlaylistSubmenu key="submenu" albumId="album-1" />],
  ])('keeps the dialog open for %s in a context menu', async (_case, submenu) => {
    customRender(
      <ContextMenu>
        <ContextMenuTrigger>row</ContextMenuTrigger>
        <ContextMenuContent>{submenu}</ContextMenuContent>
      </ContextMenu>,
    );
    fireEvent.contextMenu(screen.getByText('row'));

    await expectDialogFromSubmenu();
  });

  it('creates the playlist on Return', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    customRender(
      <ContextMenu>
        <ContextMenuTrigger>row</ContextMenuTrigger>
        <ContextMenuContent>
          <AddToPlaylistSubmenu trackId="track-1" />
        </ContextMenuContent>
      </ContextMenu>,
    );
    fireEvent.contextMenu(screen.getByText('row'));
    screen.getByRole('menuitem', { name: 'Add to playlist' }).focus();
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'New playlist…' }));

    await user.type(await screen.findByLabelText('Playlist name'), 'Road trip{Enter}');

    expect(createPlaylist).toHaveBeenCalledExactlyOnceWith({ name: 'Road trip' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open for an album in a dropdown menu', async () => {
    customRender(
      <DropdownMenu>
        <DropdownMenuTrigger>open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuSub>
            <AddAlbumToPlaylistDropdownSubmenu albumId="album-1" />
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'open' }));

    await expectDialogFromSubmenu();
  });
});
