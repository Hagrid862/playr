import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHONE_QUERY } from '@/lib/breakpoints';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from './context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './dropdown-menu';

const onPick = vi.fn();

const menus = [
  {
    name: 'dropdown menu',
    open: async () => {
      customRender(
        <DropdownMenu>
          <DropdownMenuTrigger>open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Reorder</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={onPick}>Added last</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>,
      );
      await userEvent.setup().click(screen.getByRole('button', { name: 'open' }));
    },
  },
  {
    name: 'context menu',
    open: async () => {
      customRender(
        <ContextMenu>
          <ContextMenuTrigger>row</ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuSub>
              <ContextMenuSubTrigger>Reorder</ContextMenuSubTrigger>
              <ContextMenuSubContent>
                <ContextMenuItem onSelect={onPick}>Added last</ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
          </ContextMenuContent>
        </ContextMenu>,
      );
      fireEvent.contextMenu(screen.getByText('row'));
    },
  },
];

describe.each(menus)('submenu of a $name on a phone', ({ open }) => {
  const matchMedia = window.matchMedia;

  beforeEach(() => {
    vi.clearAllMocks();
    window.matchMedia = vi.fn((query: string) => ({
      ...matchMedia(query),
      matches: query === PHONE_QUERY,
    }));
  });

  afterEach(() => {
    window.matchMedia = matchMedia;
  });

  it('opens and closes inside the parent menu', async () => {
    const user = userEvent.setup();
    await open();
    const trigger = screen.getByRole('menuitem', { name: 'Reorder' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    // One menu: the choices are not in a panel of their own beside it.
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(screen.getByRole('menu')).toContainElement(
      screen.getByRole('menuitem', { name: 'Added last' }),
    );

    await user.click(trigger);

    expect(screen.queryByRole('menuitem', { name: 'Added last' })).not.toBeInTheDocument();
  });

  it('picks a choice and closes the menu', async () => {
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByRole('menuitem', { name: 'Reorder' }));
    await user.click(screen.getByRole('menuitem', { name: 'Added last' }));

    expect(onPick).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
