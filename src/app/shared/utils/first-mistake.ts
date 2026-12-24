const WRONG = '[aria-invalid="true"], .ng-invalid.ng-touched:is(input, select, textarea), ng-select.ng-invalid.ng-touched input';

/** Whether part of it is scrolled away or behind something (the foot of a page that stays on screen). */
function hidden(box: Element): boolean {
  const { left, width, top, bottom } = box.getBoundingClientRect();
  return [top + 1, bottom - 1].some(y => !box.contains(document.elementFromPoint(left + width / 2, y)));
}

/**
 * Save was refused: puts the cursor in the first field that is wrong and brings it on screen with its label and its message. Call it
 * after `markAllAsTouched()`. `inside` is where to look: left out, the window on top, or the page when none is open. A form with a
 * real submit button gets this by itself (UiFocusInvalidDirective); Save in the foot of a window is outside the form, so on a phone
 * nothing visible happened (UI-05, 24 Dec 2026).
 */
export function goToFirstMistake(inside?: ParentNode): void {
  setTimeout(() => {   // once the messages are drawn
    const windows = document.querySelectorAll('.ui-modal-pane');
    const place = inside ?? windows[windows.length - 1] ?? document;
    const field = Array.from(place.querySelectorAll<HTMLElement>(WRONG)).find(f => f.getClientRects().length > 0);
    if (!field) { return; }
    field.focus({ preventScroll: true });
    const box = field.closest('.ui-field, td') ?? field;
    if (hidden(box)) { box.scrollIntoView({ block: 'center' }); }
  });
}
