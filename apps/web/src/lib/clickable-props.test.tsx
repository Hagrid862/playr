import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { clickableProps } from './clickable-props';

function setup() {
  const onActivate = vi.fn();
  customRender(
    <div {...clickableProps(onActivate)} aria-label="Card">
      <button type="button">Nested</button>
    </div>,
  );
  return { onActivate, card: screen.getByRole('button', { name: 'Card' }) };
}

describe('clickableProps', () => {
  it('is focusable and activates on click, Enter and Space', () => {
    const { onActivate, card } = setup();

    card.focus();
    expect(card).toHaveFocus();
    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });

    expect(onActivate).toHaveBeenCalledTimes(3);
  });

  it('ignores other keys and keys from nested controls', () => {
    const { onActivate, card } = setup();

    fireEvent.keyDown(card, { key: 'a' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Nested' }), { key: 'Enter' });

    expect(onActivate).not.toHaveBeenCalled();
  });
});
