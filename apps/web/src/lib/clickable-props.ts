import type { KeyboardEvent } from 'react';

/**
 * Props that make a non-button element (a card or row with nested content) usable with the
 * keyboard. Prefer a real <button> or <Link> when the element has no nested controls.
 */
export function clickableProps(onActivate: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (event: KeyboardEvent) => {
      // Ignore keys coming from nested controls such as a remove button.
      if (event.target !== event.currentTarget) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      onActivate();
    },
  };
}

/** Visible keyboard focus for elements using {@link clickableProps}. */
export const clickableFocusClass =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';
