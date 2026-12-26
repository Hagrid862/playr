/**
 * The element that scrolls the page around `element`. The layouts nest several `overflow-y-auto`
 * boxes, of which the unconstrained ones only grow with their content.
 */
export function findPageScroller(element: HTMLElement): HTMLElement {
  const candidates: HTMLElement[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) candidates.push(node);
  }
  return (
    candidates.find((node) => node.scrollHeight > node.clientHeight + 1) ??
    candidates.at(-1) ??
    document.documentElement
  );
}
