import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import {
  FOLLOW_UP_TYPES, FollowUpRow, FollowUpsService, followUpTypeLabel,
} from 'src/app/shared/services/follow-ups.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { isWrong } from 'src/app/shared/validators/related-fields';
import { afterEventNote, followUpDay, lastFollowUpDay } from 'src/app/shared/utils/follow-up-day';

/** The follow-ups of one event, with a small form to plan another. Shown inside the event edit dialogs. */
@Component({
  selector: 'app-event-followups',
  templateUrl: './event-followups.component.html',
  styleUrls: ['./event-followups.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class EventFollowupsComponent implements OnChanges {
  private followUps = inject(FollowUpsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** The event whose follow-ups are shown. Nothing is shown until it is known. */
  @Input() eventId: number | string | null = null;
  /** False for Confirmed and Lost events, which no longer need chasing. */
  @Input() canAdd = true;
  /** The day of the event, for the warning about a follow-up after it. */
  @Input() eventDate: string | null = null;

  readonly types = FOLLOW_UP_TYPES;
  readonly typeLabel = followUpTypeLabel;

  rows: FollowUpRow[] = [];
  loading = false;
  /** The follow-ups could not be loaded (it said "Nothing planned yet"). */
  loadFailed = '';
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  readonly form = this.fb.group({
    dueDate: ['', [Validators.required, followUpDay]],
    type: ['call', Validators.required],
    note: ['', [Validators.maxLength(500)]],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['eventId']) {
      this.load();
    }
  }

  get id(): number | null {
    const n = Number(this.eventId);
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  get todayIso(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  get lastDay(): string { return lastFollowUpDay(); }
  readonly afterEvent = afterEventNote;

  load(): void {
    const id = this.id;
    if (id === null || !this.perm.has('followups.view')) {
      this.rows = [];
      return;
    }
    this.loading = true;
    this.loadFailed = '';
    this.followUps.forEvent(id).subscribe({
      next: rows => { this.rows = rows; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.loading = false; this.loadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  add(): void {
    const id = this.id;
    if (id === null || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving = true;
    this.followUps.create({ eventsId: id, dueDate: v.dueDate!, type: v.type as any, note: v.note }).subscribe({
      next: () => {
        this.saving = false;
        this.form.reset({ dueDate: '', type: 'call', note: '' });
        this.toast.success('Planned', 'Follow-up added.');
        this.load();
      },
      error: error => this.failed(error),
    });
  }

  /** Follow-ups whose Done is on its way: a double click sent two and the second came back as an error (review N-UI-16). */
  finishing = new Set<number>();

  markDone(row: FollowUpRow): void {
    if (this.finishing.has(row.followUpId)) return;
    this.finishing.add(row.followUpId);
    this.followUps.done(row.followUpId, {}).subscribe({
      next: () => { this.finishing.delete(row.followUpId); this.toast.success('Done', 'Follow-up completed.'); this.load(); },
      error: error => { this.finishing.delete(row.followUpId); this.failed(error); },
    });
  }

  /**
   * "Done, plan next": marks it done and plans the next one in the same save, as the Follow-ups screen's Done dialog does. Here it
   * took a Done and then a separate Add (review, UI improvement 7). Only while the booking can still take follow-ups (canAdd).
   */
  planning: number | null = null;
  readonly nextForm = this.fb.group({
    dueDate: ['', [Validators.required, followUpDay]],
    type: ['call', Validators.required],
    note: ['', [Validators.maxLength(500)]],
  });

  startNext(row: FollowUpRow): void {
    this.planning = row.followUpId;
    this.nextForm.reset({ dueDate: '', type: row.type ?? 'call', note: '' });
  }

  saveDoneAndNext(row: FollowUpRow): void {
    if (this.finishing.has(row.followUpId)) return;
    if (this.nextForm.invalid) { this.nextForm.markAllAsTouched(); return; }
    const v = this.nextForm.getRawValue();
    this.finishing.add(row.followUpId);
    this.followUps.done(row.followUpId, { nextDueDate: v.dueDate, nextType: v.type as any, nextNote: v.note }).subscribe({
      next: () => {
        this.finishing.delete(row.followUpId);
        this.planning = null;
        this.toast.success('Done', 'Follow-up completed and the next one planned.');
        this.load();
      },
      error: error => { this.finishing.delete(row.followUpId); this.failed(error); },
    });
  }

  private failed(error: any): void {
    this.saving = false;
    Swal.fire({
      icon: 'error',
      title: 'Could not save',
      text: apiErrorText(error, 'Please try again.'),
    });
  }
}
