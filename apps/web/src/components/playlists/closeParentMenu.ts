/**
 * Closes the menu a "New playlist…" dialog was opened from. The menu stays open under the dialog,
 * because the dialog lives inside it, and Radix context menus cannot be closed through props.
 * Escape is sent after the dialog has left, so that the menu is the top layer again.
 */
export function closeParentMenu() {
  setTimeout(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  });
}
