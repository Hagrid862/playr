import { usePlayerStore } from '@/stores/player-store/player.store';
import { StreamAudioQuality } from '@repo/contracts';
import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayerStateMock } from '../test-utils/player-test-utils';
import { PlayerQualityMenu } from './PlayerQualityMenu';

vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: vi.fn(),
}));

describe('PlayerQualityMenu', () => {
  const setQuality = vi.fn();

  const renderMenu = (
    quality: StreamAudioQuality | 'auto' = 'auto',
    availableQualities: (StreamAudioQuality | 'auto')[] = [
      'auto',
      StreamAudioQuality.high,
      StreamAudioQuality.low,
    ],
  ) => {
    vi.mocked(usePlayerStore).mockReturnValue(
      createPlayerStateMock({ quality, setQuality, availableQualities }),
    );
    customRender(<PlayerQualityMenu />);
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('names the chosen quality on the button', () => {
    renderMenu(StreamAudioQuality.high);

    expect(screen.getByRole('button', { name: 'Audio quality: High' })).toHaveTextContent('High');
  });

  it('offers one choice, with the unavailable qualities disabled', async () => {
    const user = userEvent.setup();
    renderMenu(StreamAudioQuality.high);

    await user.click(screen.getByRole('button', { name: 'Audio quality: High' }));

    expect(screen.getByRole('group', { name: 'Audio quality' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'High' })).toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: 'Auto' })).not.toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: 'Low' })).not.toHaveAttribute('data-disabled');
    expect(screen.getByRole('menuitemradio', { name: 'Standard' })).toHaveAttribute(
      'data-disabled',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Lossless' })).toHaveAttribute(
      'data-disabled',
    );
  });

  it('is used with the keyboard and gives focus back', async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Audio quality: Auto' });
    trigger.focus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('menuitemradio', { name: 'Auto' })).toHaveFocus();

    // Disabled choices are skipped
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'High' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(setQuality).toHaveBeenCalledWith(StreamAudioQuality.high);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
