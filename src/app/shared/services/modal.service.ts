import { DOCUMENT, Location } from '@angular/common';
import { DestroyRef, Injectable, TemplateRef, inject } from '@angular/core';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Observable } from 'rxjs';
import { confirmDiscard, warnOnUnload } from '../guard/unsaved-changes.guard';

/** sm/md/lg/xl are centred dialogs; 'drawer' docks on the right at full height (details and long forms). */
export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'drawer';

export interface ModalOptions {
  size?: ModalSize;
  /**
   * R-40 / G-24: when it answers true, Escape, a click outside, the cross and Cancel ask "Leave without saving?" before closing.
   * `close(result)` (after a save) never asks.
   */
  isDirty?: () => boolean;
  /**
   * G-24 for dialogs that keep no dirty state of their own: once the person types, ticks or picks anything inside the dialog, it
   * counts as changed and closing asks first. Call `markSaved()` on the handle after a save that leaves the dialog open.
   */
  watchInputs?: boolean;
}

/**
 * The handle a screen gets back from `open()` and a template receives as `let-modal`.
 * It keeps the small surface the screens already used (`close`, `dismiss`), so the pop-up
 * templates did not need to change shape when the dialog library did.
 */
export class ModalRef {
  private ref?: DialogRef<unknown, unknown>;
  private isDirty?: () => boolean;
  private asking = false;
  /** Set by `watchInputs` when the person changed something in the dialog; cleared by `markSaved()`. */
  private changed = false;

  attach(ref: DialogRef<unknown, unknown>, isDirty?: () => boolean): void {
    this.ref = ref;
    if (isDirty) this.guard(isDirty);
  }

  /** `watchInputs`: what was changed has been saved (the dialog stays open, for example to show a result). */
  markSaved(): void { this.changed = false; }

  /** `watchInputs`: the person changed something (called by ModalService from the dialog's own input events). */
  noteChange(): void { this.changed = true; }

  /** `watchInputs`: guard on what the person changed since opening or the last `markSaved()`. */
  watchChanges(): void { this.guard(() => this.changed); }

  /**
   * From now on Escape, a click outside, the cross and `dismiss()` ask "Leave without saving?" while `isDirty()` is true.
   * Content inside a dialog can call it itself: it receives this handle as `DIALOG_DATA` (the booking edit dialog does).
   */
  guard(isDirty: () => boolean): void {
    const first = !this.isDirty;
    this.isDirty = isDirty;
    if (!this.ref || !first) return;
    // the dialog no longer closes itself: Escape and the backdrop go through dismiss(), which can ask first
    this.ref.disableClose = true;
    this.ref.backdropClick.subscribe(() => this.dismiss());
    this.ref.keydownEvents.subscribe(e => { if (e.key === 'Escape') { e.preventDefault(); this.dismiss(); } });
  }

  /** Whether closing now would lose something the person changed. */
  hasUnsavedChanges(): boolean {
    return !!this.isDirty?.();
  }

  /** Closes the pop-up, optionally handing a result to whoever is listening to `closed`. */
  close(result?: unknown): void {
    this.ref?.close(result);
  }

  /** Closes the pop-up without a result (the cross, Cancel, or Escape); asks first when it holds unsaved changes. */
  dismiss(_reason?: unknown): void {
    if (!this.isDirty?.()) {
      this.ref?.close();
      return;
    }
    if (this.asking) return;
    this.asking = true;
    confirmDiscard('What you changed in this window has not been saved.').then(leave => {
      this.asking = false;
      if (leave) this.ref?.close();
    });
  }

  get closed(): Observable<unknown> {
    return this.ref!.closed;
  }
}

/**
 * Opens a template as a modal pop-up on the Angular CDK dialog: it traps focus, returns focus to
 * what opened it, closes on Escape or a click outside, and closes when the person goes Back or Forward.
 *
 * One that holds unsaved changes asks first, whichever way the person leaves (UI-07, 23 Dec 2026): Back, Forward and a typed address
 * through `openWindowGuard` on the staff screens, closing the tab or reloading through the browser's own question. The dialog
 * library closed it on Back before anything could ask.
 * Styling lives in `assets/ui/theme.css` (`.ui-modal-*`).
 */
@Injectable({ providedIn: 'root' })
export class ModalService {
  private dialog = inject(Dialog);

  private readonly overlay = inject(Overlay);
  /** The dialogs open now, so a page-wide action (the quick finder) can ask before it closes one holding unsaved changes. */
  private readonly openHandles = new Set<ModalRef>();

  constructor() {
    const back = inject(Location).subscribe(() => { if (!this.hasUnsavedChanges()) { this.dialog.closeAll(); } });
    const view = inject(DOCUMENT).defaultView;
    const unload = (event: BeforeUnloadEvent) => warnOnUnload(event, this.hasUnsavedChanges());
    view?.addEventListener('beforeunload', unload);
    // A window closed while a question on top of it is still fading out: SweetAlert then puts back the "hidden" it found behind itself,
    // and the whole app stayed hidden from screen readers (after Issue invoice, 1 Jan 2027). With no window open there is nothing to put back.
    const shown = this.dialog.afterAllClosed.subscribe(() =>
      document.querySelectorAll('body > [data-previous-aria-hidden]').forEach(el => el.removeAttribute('data-previous-aria-hidden')));
    inject(DestroyRef).onDestroy(() => { back.unsubscribe(); shown.unsubscribe(); view?.removeEventListener('beforeunload', unload); });
  }

  open(template: TemplateRef<unknown>, options: ModalOptions = {}): ModalRef {
    const handle = new ModalRef();
    const drawer = options.size === 'drawer';
    const ref = this.dialog.open(template, {
      data: handle,
      panelClass: ['ui-modal-pane', `ui-modal-${options.size ?? 'md'}`],
      backdropClass: 'ui-backdrop',
      hasBackdrop: true,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      closeOnNavigation: false,   // see the constructor: one with unsaved changes asks first
      // The CDK defaults aria-modal to false, so screen readers could wander into the page behind the dialog.
      ariaModal: true,
      maxWidth: drawer ? '100vw' : '95vw',
      // dvh: on phones 100vh is taller than what is visible under the browser bar, so the foot of a dialog was cut off
      maxHeight: drawer ? '100dvh' : '92dvh',
      // a drawer is the same dialog (focus trap, Esc, backdrop click, aria) placed on the right edge
      ...(drawer ? { height: '100%', positionStrategy: this.overlay.position().global().right('0').top('0') } : {}),
    });
    handle.attach(ref, options.isDirty);
    this.openHandles.add(handle);
    ref.closed.subscribe(() => this.openHandles.delete(handle));
    if (options.watchInputs) handle.watchChanges();
    // Name the dialog by its title for screen readers (T38): the CDK container carries the dialog's id and role.
    setTimeout(() => {
      const box = document.getElementById(ref.id);
      if (box && options.watchInputs) {
        // typing and ticking fire input/change; a pick from an ng-select list is a click on one of its options
        const changed = () => handle.noteChange();
        box.addEventListener('input', changed);
        box.addEventListener('change', changed);
        box.addEventListener('click', e => { if ((e.target as HTMLElement | null)?.closest?.('.ng-option')) changed(); });
      }
      const title = box?.querySelector<HTMLElement>('.ui-modal-title, h1, h2, h3, h4');
      if (box && title && !box.hasAttribute('aria-labelledby')) {
        if (!title.id) title.id = `${ref.id}-title`;
        box.setAttribute('aria-labelledby', title.id);
      }
    });
    return handle;
  }

  dismissAll(): void {
    this.dialog.closeAll();
  }

  /** Whether an open dialog holds something the person changed and has not saved. */
  hasUnsavedChanges(): boolean {
    return [...this.openHandles].some(h => h.hasUnsavedChanges());
  }

  /**
   * Closes every dialog, but asks "Leave without saving?" first when one holds unsaved changes. Answers whether they were closed.
   * For actions the person did not take inside the dialog (Ctrl+K opening the quick finder, the browser's Back), which used to
   * discard a half-filled form.
   */
  async dismissAllAsking(): Promise<boolean> {
    if (this.hasUnsavedChanges()) {
      if (!(await confirmDiscard('What you changed in the open window has not been saved.'))) return false;
    }
    this.dialog.closeAll();
    return true;
  }
}
