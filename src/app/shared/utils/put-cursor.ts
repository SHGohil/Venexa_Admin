/**
 * For an action that redraws part of a page without opening a window (a window sees to this itself): puts the cursor on `place` (a CSS
 * selector; a sentence needs `tabindex="-1"` to take it) once the page is redrawn. Without it the pressed button is gone, nothing is
 * selected, and someone who uses the keyboard or a screen reader starts again from the top (UI-37, 24 Dec 2026).
 *
 * The button that does the work must not be switched off meanwhile, because that loses the cursor too: give it
 * `[attr.aria-disabled]="busy ? 'true' : null"`, which looks the same, and refuse a second press in the method.
 */
export function putCursor(place: string): void {
  setTimeout(() => document.querySelector<HTMLElement>(place)?.focus());
}
