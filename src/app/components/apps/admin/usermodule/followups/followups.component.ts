import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import {
  FOLLOW_UP_TYPES, FollowUpRow, FollowUpSummary, FollowUpView, FollowUpsService, followUpTypeLabel,
} from 'src/app/shared/services/follow-ups.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { telHref, waHref } from 'src/app/shared/utils/phone-links';

/** Who has to be contacted, and when: today's list, what is overdue, what is coming, and what is done. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { pageError } from 'src/app/shared/utils/page-error';
import { isWrong, onlyWhen, recheck } from 'src/app/shared/validators/related-fields';
import { afterEventNote, followUpDay, lastFollowUpDay } from 'src/app/shared/utils/follow-up-day';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-followups',
  templateUrl: './followups.component.html',
  styleUrls: ['./followups.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FollowupsComponent implements OnInit {
  private followUps = inject(FollowUpsService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  private readonly address = new ListAddress();
  pageSize = savedPageSize();
  readonly types = FOLLOW_UP_TYPES;
  readonly typeLabel = followUpTypeLabel;

  view: FollowUpView = 'today';
  rows: FollowUpRow[] = [];
  total = 0;
  page = 1;
  loading = true;
  /** The list could not be loaded: say so, rather than "nothing due". */
  loadFailed = '';
  summary: FollowUpSummary | null = null;

  /** The follow-up open in a dialog. */
  current: FollowUpRow | null = null;
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;

  /** Tap to call and WhatsApp for the guest's number (review, UI improvement 7). */
  readonly tel = telHref;
  readonly wa = waHref;
  readonly doneForm = this.fb.group({
    note: ['', [Validators.maxLength(500)]],
    planNext: [false],
    nextDueDate: ['', onlyWhen(v => !!v.planNext, Validators.required, followUpDay)],
    nextType: ['call'],
    nextNote: ['', [Validators.maxLength(500)]],
  });

  readonly rescheduleForm = this.fb.group({
    dueDate: ['', [Validators.required, followUpDay]],
    type: ['call', Validators.required],
    note: ['', [Validators.maxLength(500)]],
  });

  ngOnInit(): void {
    recheck(this.doneForm, ['planNext'], ['nextDueDate']);
    this.view = (['overdue', 'upcoming', 'done'] as const).find(v => v === this.address.text('tab')) ?? 'today';
    this.load(this.address.page);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  /** Today in the browser's calendar, as yyyy-mm-dd, for the date inputs' minimum. */
  get todayIso(): string {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  get lastDay(): string { return lastFollowUpDay(); }
  readonly afterEvent = afterEventNote;

  setView(view: FollowUpView): void {
    this.view = view;
    this.load(1);
  }

  /** One answer of each kind at a time: a slower answer for the tab left behind showed under the tab now open. */
  private readonly listCall = new Latest();
  private readonly summaryCall = new Latest();

  load(page: number): void {
    this.loading = true;
    this.loadFailed = '';
    this.page = page;
    this.address.remember({ tab: this.view === 'today' ? null : this.view, page });
    this.summaryCall.run(this.followUps.summary(), { next: s => { this.summary = s; this.cdr.markForCheck(); }, error: () => {} });
    this.listCall.run(this.followUps.list(this.view, page, this.pageSize), {
      next: result => {
        const last = Math.max(1, Math.ceil(result.total / this.pageSize));
        if (page > last) { this.load(last); return; }   // the last follow-up of the last page was just done, or an old address
        this.rows = result.items;
        this.total = result.total;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => {
        this.loading = false;
        this.loadFailed = pageError(e);
        this.cdr.markForCheck();
      },
    });
  }

  openDone(row: FollowUpRow, dialog): void {
    this.current = row;
    this.doneForm.reset({ note: '', planNext: false, nextDueDate: '', nextType: row.type, nextNote: '' });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  openReschedule(row: FollowUpRow, dialog): void {
    this.current = row;
    this.rescheduleForm.reset({ dueDate: row.dueDate.slice(0, 10), type: row.type, note: row.note ?? '' });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  saveDone(): void {
    if (this.saving) return;
    if (!this.current || this.doneForm.invalid) {
      this.doneForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.doneForm.getRawValue();
    this.saving = true;
    this.followUps.done(this.current.followUpId, {
      note: v.note,
      nextDueDate: v.planNext ? v.nextDueDate : null,
      nextType: v.planNext ? (v.nextType as any) : null,
      nextNote: v.planNext ? v.nextNote : null,
    }).subscribe({
      next: () => this.finished('Marked as done.'),
      error: error => this.failed(error),
    });
  }

  saveReschedule(): void {
    if (!this.current || this.rescheduleForm.invalid) {
      this.rescheduleForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.rescheduleForm.getRawValue();
    this.saving = true;
    this.followUps.update(this.current.followUpId, { dueDate: v.dueDate!, type: v.type as any, note: v.note })
      .subscribe({
        next: () => this.finished('Follow-up rescheduled.'),
        error: error => this.failed(error),
      });
  }

  remove(row: FollowUpRow): void {
    Swal.fire({
      icon: 'warning',
      title: 'Delete this follow-up?',
      text: 'Use this only for one added by mistake. To record that it was done, choose Done instead.',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Keep it',
      customClass: { confirmButton: 'ui-swal-danger' },
    }).then(answer => {
      if (!answer.isConfirmed) {
        return;
      }
      this.followUps.remove(row.followUpId).subscribe({
        next: () => { this.toast.success('Deleted', 'Follow-up removed.'); this.load(this.page); },
        error: error => this.failed(error),
      });
    });
  }

  private finished(message: string): void {
    this.saving = false;
    this.modal.dismissAll();
    this.toast.success('Saved', message);
    this.load(this.page);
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
