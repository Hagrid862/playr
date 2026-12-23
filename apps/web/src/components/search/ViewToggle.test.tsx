import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ViewToggle } from './ViewToggle';

describe('ViewToggle', () => {
  it('marks the current layout and reports the chosen one', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    customRender(<ViewToggle value="row" onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Grid view' }));

    expect(onChange).toHaveBeenCalledWith('grid');
  });
});
