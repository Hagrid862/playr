import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DetailActions } from './DetailActions';

describe('DetailActions', () => {
  it('plays and shuffles', async () => {
    const user = userEvent.setup();
    const onPlay = vi.fn();
    const onShuffle = vi.fn();
    customRender(<DetailActions onPlay={onPlay} onShuffle={onShuffle} />);

    await user.click(screen.getByRole('button', { name: 'Play' }));
    await user.click(screen.getByRole('button', { name: 'Shuffle' }));

    expect(onPlay).toHaveBeenCalledOnce();
    expect(onShuffle).toHaveBeenCalledOnce();
  });

  it('disables both playback buttons when there is nothing to play', () => {
    customRender(<DetailActions onPlay={vi.fn()} onShuffle={vi.fn()} playDisabled />);

    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled();
  });

  it('opens the overflow menu under the given name', async () => {
    const user = userEvent.setup();
    customRender(
      <DetailActions menuLabel="Album actions" menu={<DropdownMenuItem>Edit</DropdownMenuItem>} />,
    );

    await user.click(screen.getByRole('button', { name: 'Album actions' }));

    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
  });

  it('renders no menu trigger without menu items', () => {
    customRender(<DetailActions onPlay={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'More options' })).not.toBeInTheDocument();
  });
});
