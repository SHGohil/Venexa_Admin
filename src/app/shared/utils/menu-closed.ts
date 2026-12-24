/**
 * For a menu item (`cdkMenuItemTriggered`) that opens a question or a window: wait for this first. The menu runs the item before it
 * closes, and then gives the keyboard back to its own button, behind whatever was opened: Escape did nothing in the question. A window
 * that did keep the keyboard had nowhere to give it back to, because the menu item it came from was gone (UI-14, 24 Dec 2026).
 */
export function menuClosed(): Promise<void> {
  return new Promise(done => setTimeout(done));
}
