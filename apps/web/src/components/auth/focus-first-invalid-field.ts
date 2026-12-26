/**
 * Takes a rejected submit to the first field that has a message, once the messages have
 * rendered. On a phone that field may be far above the button that was pressed.
 */
export function focusFirstInvalidField(form: HTMLFormElement) {
  requestAnimationFrame(() => {
    form
      .querySelector<HTMLElement>('[data-invalid="true"] :is(input, button, [role="button"])')
      ?.focus();
  });
}
