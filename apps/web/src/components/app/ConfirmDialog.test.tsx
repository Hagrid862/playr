import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

const props = {
  open: true,
  onOpenChange: vi.fn(),
  title: 'Delete track',
  description: 'This cannot be undone.',
  confirmLabel: 'Delete',
  pendingLabel: 'Deleting...',
  onConfirm: vi.fn(),
};

describe('ConfirmDialog', () => {
  it('focuses Cancel so Enter does not destroy anything by accident', () => {
    customRender(<ConfirmDialog {...props} />);

    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Delete track');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('confirms and cancels', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    customRender(<ConfirmDialog {...props} onConfirm={onConfirm} onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables both actions while pending', () => {
    customRender(<ConfirmDialog {...props} isPending />);

    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
