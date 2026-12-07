import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastMessage {
  id: number;
  title: string;
  text?: string;
  tone: ToastTone;
}

// Non-destructive success feedback (Save/Update/Delete confirmations,
// Approve/Decline) previously went through the same SweetAlert2 modal as
// genuine errors and destructive "are you sure?" confirms - a blocking
// dialog the user has to dismiss for something that isn't asking anything
// of them. This gives that case its own, quieter, self-dismissing channel.
// Errors and destructive confirms are unaffected and stay on SweetAlert2.
@Injectable({ providedIn: 'root' })
export class ToastService {
  private idCounter = 0;
  private readonly _toasts = new BehaviorSubject<ToastMessage[]>([]);
  readonly toasts$ = this._toasts.asObservable();

  success(title: string, text?: string, durationMs = 3500): void {
    this.show('success', title, text, durationMs);
  }

  /** Something worth knowing that needs no action (a season applied, nothing changed). */
  info(title: string, text?: string, durationMs = 4500): void {
    this.show('info', title, text, durationMs);
  }

  /** Done, but with a caveat the person should read. */
  warning(title: string, text?: string, durationMs = 6000): void {
    this.show('warning', title, text, durationMs);
  }

  /**
   * A failure that does not need a decision (a background refresh failed, a copy to the clipboard was refused).
   * Refusals of a save still belong beside the form or in a dialog, where the typed values stay.
   */
  error(title: string, text?: string, durationMs = 8000): void {
    this.show('error', title, text, durationMs);
  }

  private show(tone: ToastTone, title: string, text: string | undefined, durationMs: number): void {
    const toast: ToastMessage = { id: ++this.idCounter, title, text, tone };
    this._toasts.next([...this._toasts.value, toast]);
    setTimeout(() => this.dismiss(toast.id), durationMs);
  }

  dismiss(id: number): void {
    this._toasts.next(this._toasts.value.filter(t => t.id !== id));
  }
}
