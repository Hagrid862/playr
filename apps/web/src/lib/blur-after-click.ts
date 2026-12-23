/**
 * A click blurs the focused field on mouse down, before the click itself has happened.
 * Showing a validation message at that moment shifts the layout, the button is released
 * over something else and the click is lost.
 */
let isMouseDown = false;
const pending: Array<() => void> = [];

function release() {
  isMouseDown = false;
  if (pending.length === 0) return;
  // The click event follows mouse up in the same task, so wait for the next one.
  setTimeout(() => {
    for (const callback of pending.splice(0)) callback();
  }, 0);
}

if (typeof window !== 'undefined') {
  window.addEventListener('mousedown', () => (isMouseDown = true), true);
  window.addEventListener('mouseup', release, true);
  // Neither of these is reliably followed by a mouse up.
  window.addEventListener('dragend', release, true);
  window.addEventListener('contextmenu', release, true);
}

/**
 * Runs a field's blur handler after the click that caused the blur, or right away when the
 * field was left without the mouse (keyboard, programmatic focus). The deferred handler is
 * dropped when the click gave focus back to the field, e.g. through its label.
 */
export function blurAfterClick(field: Element, onBlur: () => void) {
  if (!isMouseDown) {
    onBlur();
    return;
  }
  pending.push(() => {
    if (document.activeElement !== field) onBlur();
  });
}
