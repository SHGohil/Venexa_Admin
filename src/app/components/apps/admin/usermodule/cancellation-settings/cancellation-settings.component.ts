import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { HttpErrorResponse } from '@angular/common/http';
import { CancellationBand, CancellationsService } from 'src/app/shared/services/cancellations.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/** One editable step of the policy. */
interface BandRow { daysBefore: number | null; chargePercent: number | null; }

/**
 * The venue's cancellation policy: how much of a booking's value is kept when it is cancelled so many days ahead. Staff can
 * still choose another amount for one booking (it is recorded beside what the policy said). No steps means no policy: whoever
 * cancels says how much to keep each time.
 */
@Component({
  selector: 'app-cancellation-settings',
  templateUrl: './cancellation-settings.component.html',
  styleUrls: ['./cancellation-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CancellationSettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(CancellationsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  rows: BandRow[] = [];
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;
  error: string | null = null;

  ngOnInit(): void { this.load(); }

  /** What was last loaded or saved: leaving with other steps asks first, as the other settings screens do. */
  private savedKey = '[]';
  private get key(): string { return JSON.stringify(this.rows.map(r => [r.daysBefore, r.chargePercent])); }
  hasUnsavedChanges(): boolean { return !this.loading && !this.failed && !this.saving && this.key !== this.savedKey; }
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.policy(true).subscribe({
      next: bands => {
        this.rows = bands.map(b => ({ daysBefore: b.daysBefore, chargePercent: b.chargePercent }));
        this.savedKey = this.key;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); },
    });
  }

  /** A common starting point the owner can change. */
  useSuggested(): void {
    this.rows = [{ daysBefore: 90, chargePercent: 10 }, { daysBefore: 30, chargePercent: 50 }, { daysBefore: 0, chargePercent: 100 }];
  }

  add(): void {
    this.rows = [...this.rows, { daysBefore: null, chargePercent: null }];
  }

  remove(i: number): void {
    this.rows = this.rows.filter((_, index) => index !== i);
  }

  /** The steps as a customer would read them, longest notice first. */
  get summary(): string[] {
    const bands = this.validBands().sort((a, b) => b.daysBefore - a.daysBefore);
    return bands.map((b, i) => {
      const upper = i === 0 ? null : bands[i - 1].daysBefore - 1;
      const d = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
      const when = upper == null ? `${d(b.daysBefore)} or more before` : b.daysBefore === upper ? `${d(b.daysBefore)} before` : `${b.daysBefore} to ${upper} days before`;
      return `${when}: ${b.chargePercent}% kept`;
    });
  }

  private validBands(): CancellationBand[] {
    return this.rows
      .filter(r => r.daysBefore != null && r.chargePercent != null)
      .map(r => ({ daysBefore: Number(r.daysBefore), chargePercent: Number(r.chargePercent) }));
  }

  save(): void {
    this.error = null;
    if (this.rows.some(r => r.daysBefore == null || r.chargePercent == null)) {
      this.error = 'Fill in both numbers on every step, or remove the empty ones.';
      return;
    }
    this.saving = true;
    this.api.savePolicy(this.validBands()).subscribe({
      next: () => {
        this.saving = false;
        this.savedKey = this.key;
        this.toast.success('Saved', this.rows.length ? 'The cancellation policy is saved.' : 'There is no cancellation policy now.');
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.saving = false;
        this.error = apiErrorText(e, 'The policy was not saved. Please check the numbers.');
        this.cdr.markForCheck();
      },
    });
  }
}
