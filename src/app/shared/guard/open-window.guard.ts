import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { ModalService } from '../services/modal.service';

/**
 * On the staff screens as a whole (`app-routing.module.ts`): going to another page while a window with unsaved changes is open asks
 * first (UI-07, 23 Dec 2026). The menu cannot be reached behind a window, but the browser's Back and a typed address can, and they
 * closed it without a question. A page's own text is `unsavedChangesGuard`'s business.
 *
 * A session that ended goes to the sign-in page without this question: that page says what was not saved (UI-16).
 */
export function openWindowGuard(): boolean | Promise<boolean> {
  const modal = inject(ModalService);
  const ended = inject(Router).currentNavigation()?.extras.state?.['sessionEnded'];
  return ended || !modal.hasUnsavedChanges() ? true : modal.dismissAllAsking();
}
