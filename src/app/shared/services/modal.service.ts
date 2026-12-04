import { Injectable, TemplateRef, inject } from '@angular/core';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Observable } from 'rxjs';

/** sm/md/lg/xl are centred dialogs; 'drawer' docks on the right at full height (details and long forms). */
export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'drawer';

export interface ModalOptions {
  size?: ModalSize;
}

/**
 * The handle a screen gets back from `open()` and a template receives as `let-modal`.
 * It keeps the small surface the screens already used (`close`, `dismiss`), so the pop-up
 * templates did not need to change shape when the dialog library did.
 */
export class ModalRef {
  private ref?: DialogRef<unknown, unknown>;

  attach(ref: DialogRef<unknown, unknown>): void {
    this.ref = ref;
  }

  /** Closes the pop-up, optionally handing a result to whoever is listening to `closed`. */
  close(result?: unknown): void {
    this.ref?.close(result);
  }

  /** Closes the pop-up without a result (the cross, Cancel, or Escape). */
  dismiss(_reason?: unknown): void {
    this.ref?.close();
  }

  get closed(): Observable<unknown> {
    return this.ref!.closed;
  }
}

/**
 * Opens a template as a modal pop-up on the Angular CDK dialog: it traps focus, returns focus to
 * what opened it, closes on Escape or a click outside, and closes when the route changes.
 * Styling lives in `assets/ui/theme.css` (`.ui-modal-*`).
 */
@Injectable({ providedIn: 'root' })
export class ModalService {
  private readonly overlay = inject(Overlay);

  constructor(private dialog: Dialog) {}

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
      closeOnNavigation: true,
      maxWidth: drawer ? '100vw' : '95vw',
      maxHeight: drawer ? '100vh' : '92vh',
      // a drawer is the same dialog (focus trap, Esc, backdrop click, aria) placed on the right edge
      ...(drawer ? { height: '100%', positionStrategy: this.overlay.position().global().right('0').top('0') } : {}),
    });
    handle.attach(ref);
    // Name the dialog by its title for screen readers (T38): the CDK container carries the dialog's id and role.
    setTimeout(() => {
      const box = document.getElementById(ref.id);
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
}
