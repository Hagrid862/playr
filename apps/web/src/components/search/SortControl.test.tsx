import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SortControl } from './SortControl';

const OPTIONS = [
  { value: 'title', label: 'Title' },
  { value: 'time', label: 'Time' },
] as const;

describe('SortControl', () => {
  it('flips the direction the list is in', async () => {
    const user = userEvent.setup();
    const onDirectionChange = vi.fn();
    customRender(
      <SortControl
        options={OPTIONS}
        value="title"
        direction="asc"
        onValueChange={vi.fn()}
        onDirectionChange={onDirectionChange}
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Sort by' })).toHaveTextContent('Title');
    await user.click(screen.getByRole('button', { name: 'Sort descending' }));

    expect(onDirectionChange).toHaveBeenCalledWith('desc');
  });

  it('can turn the direction off', () => {
    customRender(
      <SortControl
        options={OPTIONS}
        value="title"
        direction="desc"
        directionDisabled
        onValueChange={vi.fn()}
        onDirectionChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Sort ascending' })).toBeDisabled();
  });
});
