import { CanDeactivateFn } from '@angular/router';
import Swal from 'sweetalert2';

/** A page that can hold edits not yet saved (R-40, G-24). */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks "Leave without saving?"; resolves true when nothing is unsaved or the person chooses to leave. */
export function confirmDiscard(what = 'Your changes on this page have not been saved.'): Promise<boolean> {
  return Swal.fire({
    icon: 'warning',
    title: 'Leave without saving?',
    text: what,
    showCancelButton: true,
    confirmButtonText: 'Leave without saving',
    cancelButtonText: 'Stay',
    focusCancel: true,
    customClass: { confirmButton: 'ui-swal-danger' },
  }).then(r => r.isConfirmed);
}

/**
 * Route guard for editors: moving to another screen while there are unsaved edits asks first. Closing the tab or reloading is
 * covered by the page's own `beforeunload` listener (`warnOnUnload`), because a route guard does not see it.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = component =>
  !component?.hasUnsavedChanges?.() || confirmDiscard();

/** For a `@HostListener('window:beforeunload', ['$event'])`: makes the browser ask before closing or reloading. */
export function warnOnUnload(event: BeforeUnloadEvent, dirty: boolean): void {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
}
