import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { CancellationBand, CancellationsService } from 'src/app/shared/services/cancellations.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { pageError } from 'src/app/shared/utils/page-error';
import { putCursor } from 'src/app/shared/utils/put-cursor';
import { isWrong, wholeNumber } from 'src/app/shared/validators/related-fields';

/** The API's limits (CancellationPolicy.Check), said in the box itself (POL-01, 1 Jan 2027). */
const MAX_DAYS = 730, MAX_STEPS = 10;

/** Each step has its own number of days: of two that are the same the lower one on the page is marked. */
const ownDays: ValidatorFn = (c: AbstractControl) => {
  const steps = c.parent?.parent as FormArray | undefined;
  if (!steps || c.value === null) { return null; }
  const above = steps.controls.slice(0, steps.controls.indexOf(c.parent as FormGroup));
  return above.some(step => step.get('daysBefore')!.value === c.value) ? { same: true } : null;
};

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

  private fb = inject(FormBuilder);
  readonly steps: FormArray<FormGroup> = this.fb.array<FormGroup>([]);
  readonly form = this.fb.group({ steps: this.steps });
  readonly wrong = isWrong;
  readonly maxSteps = MAX_STEPS;
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = '';
  saving = false;
  error: string | null = null;

  ngOnInit(): void {
    this.steps.valueChanges.subscribe(() => this.steps.controls.forEach(step => step.get('daysBefore')!.updateValueAndValidity({ emitEvent: false })));   // see ownDays
    this.load();
  }

  private step(daysBefore: number | null, chargePercent: number | null): FormGroup {
    return this.fb.group({
      daysBefore: [daysBefore, [Validators.required, wholeNumber, Validators.min(0), Validators.max(MAX_DAYS), ownDays]],
      chargePercent: [chargePercent, [Validators.required, Validators.min(0), Validators.max(100)]],
    });
  }

  private show(bands: CancellationBand[]): void {
    this.steps.clear();
    for (const b of bands) { this.steps.push(this.step(b.daysBefore, b.chargePercent)); }
  }

  /** What was last loaded or saved: leaving with other steps asks first, as the other settings screens do. */
  private savedKey = '[]';
  private get key(): string { return JSON.stringify(this.steps.getRawValue()); }
  hasUnsavedChanges(): boolean { return !this.loading && !this.failed && !this.saving && this.key !== this.savedKey; }
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.api.policy(true).subscribe({
      next: bands => {
        this.show(bands);
        this.savedKey = this.key;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => { this.loading = false; this.failed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** A common starting point the owner can change. */
  useSuggested(): void {
    this.show([{ daysBefore: 90, chargePercent: 10 }, { daysBefore: 30, chargePercent: 50 }, { daysBefore: 0, chargePercent: 100 }]);
  }

  add(): void {
    this.steps.push(this.step(null, null));
  }

  remove(i: number): void {
    this.steps.removeAt(i);
  }

  daysError(step: AbstractControl): string {
    const c = step.get('daysBefore')!;
    return c.hasError('required') ? 'Enter the number of days.' : c.hasError('same') ? 'Another step has this number of days.' : `A whole number from 0 to ${MAX_DAYS}.`;
  }

  /** The steps as a customer would read them, longest notice first. */
  get summary(): string[] {
    const bands = this.validBands();
    return bands.map((b, i) => {
      const upper = i === 0 ? null : bands[i - 1].daysBefore - 1;
      const d = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
      const when = upper == null ? `${d(b.daysBefore)} or more before` : b.daysBefore === upper ? `${d(b.daysBefore)} before` : `${b.daysBefore} to ${upper} days before`;
      return `${when}: ${b.chargePercent}% kept`;
    });
  }

  /** The steps without a mistake, longest notice first: a step with a wrong number is no text for a customer (POL-03). */
  private validBands(): CancellationBand[] {
    return this.steps.controls.filter(step => step.valid)
      .map(step => ({ daysBefore: Number(step.value.daysBefore), chargePercent: Number(step.value.chargePercent) }))
      .sort((a, b) => b.daysBefore - a.daysBefore);
  }

  save(): void {
    this.error = null;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    // Who cancels later normally loses more, so the numbers were probably swapped (POL-02, 1 Jan 2027; the owner's answer: ask, do not refuse).
    const bands = this.validBands(), i = bands.findIndex((b, n) => n > 0 && b.chargePercent < bands[n - 1].chargePercent);
    if (i < 0) { this.send(bands); return; }
    const said = (b: CancellationBand) => `${b.daysBefore} ${b.daysBefore === 1 ? 'day' : 'days'} before: ${b.chargePercent}% kept`;
    Swal.fire({
      icon: 'question',
      title: 'A later step keeps less than an earlier one',
      text: `${said(bands[i - 1])}, but ${said(bands[i])}. A customer who cancels later would pay less. Save it like this?`,
      showCancelButton: true,
      focusCancel: true,
      returnFocus: false,
      confirmButtonText: 'Save it like this',
      cancelButtonText: 'Change the steps',
    }).then(answer => {
      if (answer.isConfirmed) { this.send(bands); return; }
      putCursor(`#csPct${this.steps.controls.findIndex(step => step.value.daysBefore === bands[i].daysBefore)}`);
    });
  }

  private send(bands: CancellationBand[]): void {
    const key = this.key;
    this.saving = true;
    this.api.savePolicy(bands).subscribe({
      next: () => {
        this.saving = false;
        this.savedKey = key;
        this.toast.success('Saved', bands.length ? 'The cancellation policy is saved.' : 'There is no cancellation policy now.');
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
