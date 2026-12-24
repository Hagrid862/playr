import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FilterPicker } from './FilterPicker';

const options = [
  { id: '1', name: 'Łódź Kaliska' },
  { id: '2', name: 'Zeus' },
];

describe('FilterPicker', () => {
  it('finds a name without typing its Polish letters and chooses it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    customRender(
      <FilterPicker label="Artist" options={options} value={undefined} onChange={onChange} />,
    );

    await user.click(screen.getByRole('button', { name: 'Filter by artist' }));
    await user.type(screen.getByRole('textbox', { name: 'Search artist' }), 'lodz');

    expect(screen.queryByRole('button', { name: 'Zeus' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Łódź Kaliska' }));
    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('says the choices failed to load instead of "No matches", and retries', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    customRender(
      <FilterPicker
        label="Genre"
        options={[]}
        value={undefined}
        onChange={vi.fn()}
        isError
        onRetry={onRetry}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Filter by genre' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load genres.');
    expect(screen.queryByText('No matches')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('shows the chosen value and clears it', async () => {
    const onChange = vi.fn();
    customRender(<FilterPicker label="Genre" options={options} value="2" onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Genre: Zeus' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Clear genre filter' }));

    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});
