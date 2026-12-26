import { afterEach, describe, expect, it } from 'vitest';
import { findPageScroller } from './page-scroller';

function box(scrollHeight: number, clientHeight: number) {
  const element = document.createElement('div');
  element.style.overflowY = 'auto';
  Object.defineProperty(element, 'scrollHeight', { value: scrollHeight });
  Object.defineProperty(element, 'clientHeight', { value: clientHeight });
  return element;
}

describe('findPageScroller', () => {
  afterEach(() => document.body.replaceChildren());

  function mount(outer: HTMLElement, inner: HTMLElement) {
    const list = document.createElement('div');
    inner.append(list);
    outer.append(inner);
    document.body.append(outer);
    return list;
  }

  it('skips a box that only grows with its content', () => {
    const outer = box(2000, 800);
    const list = mount(outer, box(1800, 1800));

    expect(findPageScroller(list)).toBe(outer);
  });

  it('takes the outermost box while nothing overflows yet', () => {
    const outer = box(500, 800);
    const list = mount(outer, box(300, 300));

    expect(findPageScroller(list)).toBe(outer);
  });

  it('falls back to the document', () => {
    const list = document.createElement('div');
    document.body.append(list);

    expect(findPageScroller(list)).toBe(document.documentElement);
  });
});
