import { inject } from '@angular/core';
import { CanDeactivateFn, Router } from '@angular/router';
import Swal from 'sweetalert2';

/** A page that can hold edits not yet saved (R-40, G-24). */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Asks "Leave without saving?"; resolves true when the person chooses to leave.
 *
 * It resolves only once the pop-up has **fully** closed (`didClose`). SweetAlert hides the rest of the page from screen readers
 * while it is open and puts back what it found when its closing animation ends; its own promise resolves before that. Closing
 * a dialog in between (the dialog un-hides the page) let SweetAlert then hide the whole app again, so a screen reader, and the
 * e2e tests, found no named control on the page afterwards (found 07 Dec 2026).
 */
export function confirmDiscard(what = 'Your changes on this page have not been saved.'): Promise<boolean> {
  // Stay answers at once (nothing is closed after it, and a quick next click must be heard); only Leave waits for didClose.
  return new Promise<boolean>(resolve => {
    let leave = false;
    void Swal.fire({
      icon: 'warning',
      title: 'Leave without saving?',
      text: what,
      showCancelButton: true,
      confirmButtonText: 'Leave without saving',
      cancelButtonText: 'Stay',
      focusCancel: true,
      customClass: { confirmButton: 'ui-swal-danger' },
      preConfirm: () => { leave = true; return true; },
      didClose: () => { if (leave) resolve(true); },
    }).then(r => { if (!r.isConfirmed) resolve(false); });
  });
}

/**
 * Route guard for editors: moving to another screen while there are unsaved edits asks first. Closing the tab or reloading is
 * covered by the page's own `beforeunload` listener (`warnOnUnload`), because a route guard does not see it.
 *
 * On the way to the sign-in page because the session ended (UI-16) the question says so, and what staying is good for.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = component => {
  if (!component?.hasUnsavedChanges?.()) { return true; }
  const ended = inject(Router).currentNavigation()?.extras.state?.['sessionEnded'];
  return confirmDiscard(ended
    ? 'Your session has ended, so your changes on this page could not be saved. To keep them, choose Stay, sign in again in another tab, then come back here and save.'
    : undefined);
};

/** For a `@HostListener('window:beforeunload', ['$event'])`: makes the browser ask before closing or reloading. */
export function warnOnUnload(event: BeforeUnloadEvent, dirty: boolean): void {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
}
