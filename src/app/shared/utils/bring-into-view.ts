/**
 * Scrolls `box`, and only the box, so that `item` is in its middle. Does nothing when all of the item can be seen already, or when
 * either is not shown. (`scrollIntoView` moves the page as well.) Something that stays at the left of the box is left out with
 * `scroll-padding-left` in the styles.
 */
export function bringIntoView(box: HTMLElement, item: HTMLElement, way: 'across' | 'down'): void {
  const [b, i] = [box.getBoundingClientRect(), item.getBoundingClientRect()];
  const lead = parseFloat(getComputedStyle(box).scrollPaddingLeft) || 0;
  const [from, to, start, end] = way === 'across' ? [b.left + lead, b.right, i.left, i.right] : [b.top, b.bottom, i.top, i.bottom];
  if (b.width === 0 || start === end || (start >= from && end <= to)) return;
  const by = (start + end) / 2 - (from + to) / 2;
  if (way === 'across') box.scrollLeft += by; else box.scrollTop += by;
}
