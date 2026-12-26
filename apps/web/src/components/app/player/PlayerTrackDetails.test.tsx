import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerTrackDetails } from './PlayerTrackDetails';

function measureAs(scrollHeight: number, clientHeight: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
}

describe('PlayerTrackDetails', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('can be reached and scrolled when the names do not fit', () => {
    measureAs(300, 120);

    customRender(<PlayerTrackDetails>A very long title</PlayerTrackDetails>);

    expect(screen.getByRole('region', { name: 'Track details' })).toHaveAttribute('tabindex', '0');
  });

  it('stays out of the tab order when everything is on screen', () => {
    measureAs(100, 120);

    customRender(<PlayerTrackDetails>Short</PlayerTrackDetails>);

    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('starts a new track at the top without taking focus away', () => {
    measureAs(300, 120);
    const details = (trackId: string) => (
      <PlayerTrackDetails trackId={trackId}>
        <button type="button">Favorite</button>
      </PlayerTrackDetails>
    );
    const { rerender } = customRender(details('first'));
    const scroller = screen.getByRole('region', { name: 'Track details' });
    scroller.scrollTop = 80;
    screen.getByRole('button', { name: 'Favorite' }).focus();

    rerender(details('second'));

    expect(scroller.scrollTop).toBe(0);
    expect(screen.getByRole('button', { name: 'Favorite' })).toHaveFocus();
  });
});
