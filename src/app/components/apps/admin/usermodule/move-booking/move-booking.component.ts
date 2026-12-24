import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, TemplateRef, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, Subscription, catchError, debounceTime, of, switchMap } from 'rxjs';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ModalRef, ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PostponeDone, PostponePlan, PostponeRequest, PostponeService, moveWasRequested } from 'src/app/shared/services/postpone.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { localDay } from 'src/app/shared/utils/local-day';
import { apiErrorText, apiRefusalText } from 'src/app/shared/utils/api-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';

/**
 * "Move to another date…" on a booking (backlog T36): for someone who changes bookings directly (events.edit.direct). Someone whose
 * edits wait for approval (events.edit.request only) gets "Request a move…" with the same dialog, and the move is filed for approval
 * instead of made (GAP-03); the API decides which by the same edit rule. The dialog
 * asks for the new first day (and, if needed, other halls or slots), shows what the API says would happen (whether the new date is
 * free, other people's holds there, prices on the new date, the payment plan, tasks and run of show, what stays as it was, whether
 * the customer is told), and moves it all at once. Every figure comes from the API; the screen only shows it.
 */
@Component({
  selector: 'app-move-booking',
  templateUrl: './move-booking.component.html',
  styleUrls: ['./move-booking.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MoveBookingComponent {
  @Input({ required: true }) eventId!: number;

  /** The booking's version as the page loaded it; a booking changed since is refused. */
  @Input() rowVersion: string | null = null;

  /** Smaller button (inside another dialog). */
  @Input() compact = false;

  /** The booking moved: the page reloads it. */
  @Output() moved = new EventEmitter<PostponeDone>();

  /** The move was sent for approval; the booking is unchanged until it is approved. */
  @Output() requested = new EventEmitter<void>();

  perm = inject(PermissionService);
  private api = inject(PostponeService);
  private lists = inject(EventDataService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  private ref: ModalRef | null = null;
  private asks = new Subject<void>();
  private asking?: Subscription;

  readonly today = localDay();

  /** The button is shown to anyone who may change bookings, directly or by asking. */
  get canMove(): boolean { return this.perm.has('events.edit.direct') || this.perm.has('events.edit.request'); }

  /** Their edits wait for approval, so the dialog asks for the move rather than making it. The API decides; this only words it. */
  get asksForApproval(): boolean { return !this.perm.has('events.edit.direct') && this.perm.has('events.edit.request'); }   // today by the local calendar (F6; staff browsers are on India time)

  newDate = '';
  newEndDate = '';
  changeSpaces = false;
  venueIds: number[] = [];
  timeIds: number[] = [];
  movePlan = true;
  moveTasks = true;
  notifyCustomer = true;
  reason = '';

  venues: any[] = [];
  times: any[] = [];
  plan: PostponePlan | null = null;
  checking = false;
  saving = false;
  error: string | null = null;

  open(dialog: TemplateRef<unknown>): void {
    this.newDate = '';
    this.newEndDate = '';
    this.changeSpaces = false;
    this.venueIds = [];
    this.timeIds = [];
    this.movePlan = this.moveTasks = this.notifyCustomer = true;
    this.reason = '';
    this.tried = false;
    this.plan = null;
    this.error = null;
    if (!this.venues.length) {
      this.lists.getvenue().pipe(catchError(() => of([]))).subscribe((v: any) => { this.venues = (v ?? []).filter((x: any) => x.isActive !== false); this.cdr.markForCheck(); });
      this.lists.getTime(null, null).pipe(catchError(() => of([]))).subscribe((t: any) => { this.times = (t ?? []).filter((x: any) => x.isActive !== false); this.cdr.markForCheck(); });
    }
    // Every change asks the API again, the latest answer wins.
    this.asking?.unsubscribe();
    this.asking = this.asks.pipe(
      debounceTime(250),
      switchMap(() => {
        this.checking = true;
        this.error = null;
        this.cdr.markForCheck();
        return this.api.preview(this.eventId, this.body()).pipe(catchError((e: HttpErrorResponse) => { this.error = this.text(e); return of(null); }));
      }),
    ).subscribe(plan => {
      this.checking = false;
      this.plan = plan;
      // The first answer fills the hall and slot pickers with the booking's own, so changing them starts from there.
      if (plan && !this.changeSpaces) {
        this.venueIds = plan.venueIds.split(',').filter(Boolean).map(Number);
        this.timeIds = plan.eventTimeIds.split(',').filter(Boolean).map(Number);
      }
      this.cdr.markForCheck();
    });
    this.ref = this.modal.open(dialog, { size: 'lg', watchInputs: true });
    this.ref.closed.subscribe(() => this.asking?.unsubscribe());
  }

  /** Something that changes the answer was changed. */
  check(): void {
    if (!this.newDate) { this.plan = null; return; }
    // Marked at once, not when the 250 ms wait ends: in between, Move acted on the preview for the earlier choice (review N-UI-17).
    this.checking = true;
    this.asks.next();
  }

  private body(): PostponeRequest {
    return {
      newDate: this.newDate,
      newEndDate: this.newEndDate || null,
      venueIds: this.changeSpaces ? this.venueIds.join(',') : null,
      eventTimeIds: this.changeSpaces ? this.timeIds.join(',') : null,
      movePlan: this.movePlan,
      moveTasks: this.moveTasks,
      notifyCustomer: this.notifyCustomer,
      reason: this.reason.trim() || null,
      rowVersion: this.rowVersion,
    };
  }

  /** How far the booking moves, in words. */
  get shift(): string {
    const d = this.plan?.daysMoved ?? 0;
    if (d === 0) return 'same day';
    const n = Math.abs(d);
    return `${n} day${n === 1 ? '' : 's'} ${d > 0 ? 'later' : 'earlier'}`;
  }

  get movingInstalments(): number {
    return this.plan?.instalments.filter(i => i.newDueDate !== i.dueDate).length ?? 0;
  }

  /** The button was pressed without a reason: from then on the box says so. */
  tried = false;
  get reasonWrong(): boolean { return this.tried && !this.reason.trim(); }

  confirm(): void {
    this.error = null;
    if (!this.plan?.canMove || this.checking || this.saving) return;
    this.tried = true;
    if (this.reasonWrong) { goToFirstMistake(); return; }
    this.saving = true;
    this.api.move(this.eventId, this.body()).subscribe({
      next: answer => {
        this.saving = false;
        this.ref?.close();
        if (moveWasRequested(answer)) {
          this.toast.success('Sent for approval', answer.message);
          this.requested.emit();
          return;
        }
        const done = answer;
        const extra = [
          done.instalmentsMoved ? `${done.instalmentsMoved} instalment${done.instalmentsMoved === 1 ? '' : 's'} moved` : '',
          done.tasksMoved ? `${done.tasksMoved} task${done.tasksMoved === 1 ? '' : 's'} moved` : '',
          done.customerTold ? 'the customer was told on WhatsApp' : '',
        ].filter(Boolean).join(', ');
        this.toast.success('Booking moved', `Now on ${new Date(done.newDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}${extra ? '; ' + extra : ''}.`);
        this.moved.emit(done);
      },
      error: (e: HttpErrorResponse) => { this.saving = false; this.error = this.text(e); this.cdr.markForCheck(); },
    });
  }

  private text(e: HttpErrorResponse): string {
    const said = apiRefusalText(e);
    if (said) return said;
    if (e.status === 404) return 'This booking cannot be found, or you cannot see it.';
    if (e.status === 403) return 'You are not allowed to move bookings.';
    return apiErrorText(e, this.asksForApproval ? 'The move was not sent. Please try again.' : 'The booking was not moved. Please try again.');
  }
}
