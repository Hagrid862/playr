import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blurAfterClick } from './blur-after-click';

describe('blurAfterClick', () => {
  let field: HTMLInputElement;

  beforeEach(() => {
    vi.useFakeTimers();
    field = document.body.appendChild(document.createElement('input'));
  });

  afterEach(() => {
    window.dispatchEvent(new MouseEvent('mouseup'));
    vi.runAllTimers();
    vi.useRealTimers();
    field.remove();
  });

  it('runs at once when the mouse is not pressed', () => {
    const onBlur = vi.fn();

    blurAfterClick(field, onBlur);

    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it.each(['mouseup', 'dragend', 'contextmenu'])(
    'waits for %s and the click that follows it',
    (releaseEvent) => {
      const onBlur = vi.fn();
      window.dispatchEvent(new MouseEvent('mousedown'));

      blurAfterClick(field, onBlur);
      window.dispatchEvent(new MouseEvent(releaseEvent));

      expect(onBlur).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(onBlur).toHaveBeenCalledTimes(1);
    },
  );

  it('does not run when the click gave focus back to the field', () => {
    const onBlur = vi.fn();
    window.dispatchEvent(new MouseEvent('mousedown'));

    blurAfterClick(field, onBlur);
    window.dispatchEvent(new MouseEvent('mouseup'));
    field.focus();
    vi.runAllTimers();

    expect(onBlur).not.toHaveBeenCalled();
  });
});
