import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnDestroy, OnInit, TemplateRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import * as FileSaver from 'file-saver';
import { Observable } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { ModalRef, ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { forkJoin } from 'rxjs';
import { MarginRow, TdsPayableRow, VendorAdvanceRow, VendorBillRow, VendorReport, VendorRow, VendorsService } from 'src/app/shared/services/vendors.service';
import { apiErrorText, apiErrorTextAsync } from 'src/app/shared/utils/api-error';
import { localDay } from 'src/app/shared/utils/local-day';
import { Latest } from 'src/app/shared/utils/latest';
import { isRefused, pageError } from 'src/app/shared/utils/page-error';

type Tab = 'vendors' | 'dues' | 'margin' | 'tds';

// The API's own rules (VendorsController), in either case and with spaces around them: it stores them trimmed and in capitals.
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i;
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/i;
const typed = (control: AbstractControl | null): string => String(control?.value ?? '').trim();
const looksLike = (pattern: RegExp): ValidatorFn => control => (!typed(control) || pattern.test(typed(control)) ? null : { pattern: true });
/** On the PAN: characters 3 to 12 of a GSTIN are the PAN, so the two must agree when both are given. */
const panOfGstin: ValidatorFn = control => {
  const gstin = typed(control.parent?.get('gstin') ?? null);
  const pan = typed(control);
  return GSTIN.test(gstin) && PAN.test(pan) && gstin.slice(2, 12).toUpperCase() !== pan.toUpperCase() ? { panOfGstin: true } : null;
};

/** One month's TDS under one section: what must be deposited, and by when. */
export interface TdsMonth { month: string; section: string; tds: number; payments: number; depositDue: string; }

/**
 * Vendors and what the venue spends on its events: the vendor list, what is still owed to them, each event's margin, and the TDS
 * kept back from vendors that must be deposited. Bills and payments are recorded on each booking.
 *
 * A vendor is added and changed in a side window like a customer (UI-12, 23 Dec 2026): the form used to open inside the card, with
 * no star on what is required and one message at a time below it, whichever field was wrong.
 */
@Component({
  selector: 'app-vendors',
  templateUrl: './vendors.component.html',
  styleUrls: ['./vendors.component.scss'],
  imports: [DatePipe, DecimalPipe, FormsModule, ReactiveFormsModule, RouterLink, SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorsComponent implements OnInit, OnDestroy {
  private readonly api = inject(VendorsService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly modal = inject(ModalService);
  private readonly destroyRef = inject(DestroyRef);
  readonly perm = inject(PermissionService);

  readonly tabs: { value: Tab; label: string }[] = [
    { value: 'vendors', label: 'Vendors' }, { value: 'dues', label: 'Still owed' }, { value: 'margin', label: 'Event margin' }, { value: 'tds', label: 'TDS to deposit' },
  ];
  tab: Tab = 'vendors';
  loading = false;
  private readonly list = new Latest();
  failed: string | null = null;

  categories: string[] = [];
  search = '';
  /** The vendor search runs as you type, like every other list (it ran only on Enter, and nothing said so). */
  private typing?: ReturnType<typeof setTimeout>;
  typed(): void {
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.load(), 300);
  }
  ngOnDestroy(): void { clearTimeout(this.typing); }
  showOff = false;
  vendors: VendorRow[] = [];
  /** The vendor being changed; null while one is added. */
  editing: VendorRow | null = null;
  // the numbers and the email are judged when the person leaves the field, not at the first character
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    category: ['', Validators.required],
    contactName: [''],
    phone: [''],
    email: ['', { validators: Validators.email, updateOn: 'blur' as const }],
    gstin: ['', { validators: looksLike(GSTIN), updateOn: 'blur' as const }],
    pan: ['', { validators: [looksLike(PAN), panOfGstin], updateOn: 'blur' as const }],
    address: [''],
    notes: [''],
    isActive: [true],
  });
  private window: ModalRef | null = null;
  saving = false;
  formError: string | null = null;

  dues: VendorBillRow[] = [];
  /** Money paid to vendors with no bill against it yet. */
  advances: VendorAdvanceRow[] = [];
  margins: MarginRow[] = [];
  tdsRows: TdsPayableRow[] = [];
  from = monthStart();
  to = localDay();

  get canManage(): boolean { return this.perm.has('vendors.manage'); }
  get owedTotal(): number { return this.dues.reduce((s, d) => s + d.due, 0); }
  get advancesTotal(): number { return this.advances.reduce((s, a) => s + a.payment.amount + a.payment.tdsAmount, 0); }
  get marginTotals(): { revenue: number; cost: number; margin: number } {
    return this.margins.reduce((t, m) => ({ revenue: t.revenue + m.revenue, cost: t.cost + m.cost, margin: t.margin + m.margin }), { revenue: 0, cost: 0, margin: 0 });
  }

  /** The TDS rows added up by month and section, as they are deposited (one challan per section and month). */
  get tdsMonths(): TdsMonth[] {
    const months = new Map<string, TdsMonth>();
    for (const r of this.tdsRows) {
      const key = r.deductedOn.slice(0, 7) + '|' + (r.section ?? '');
      const m = months.get(key) ?? { month: r.deductedOn.slice(0, 7) + '-01', section: r.section ?? '', tds: 0, payments: 0, depositDue: r.depositDue };
      m.tds += r.tds;
      m.payments += 1;
      months.set(key, m);
    }
    return [...months.values()];
  }

  ngOnInit(): void {
    this.form.controls.gstin.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.form.controls.pan.updateValueAndValidity());
    this.loadCategories();
    this.load();
  }

  private loadCategories(): void {
    this.api.options().subscribe({ next: o => { this.categories = o.categories; this.cdr.markForCheck(); }, error: () => undefined });
  }

  /** The dates of a report were refused: only other dates help, so there is no Try again. */
  refused = false;

  /** Try again after a failed load: the kinds of vendor too, if they did not arrive either. */
  retry(): void {
    if (!this.categories.length) { this.loadCategories(); }
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab = tab;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = null;
    const fail = (e: unknown) => { this.loading = false; this.failed = pageError(e); this.refused = isRefused(e); this.cdr.markForCheck(); };
    const ok = () => { this.loading = false; this.cdr.markForCheck(); };
    // one answer at a time, for the tab, search and dates asked for last (review UI-9)
    switch (this.tab) {
      case 'vendors': this.list.run(this.api.list(this.search.trim(), this.showOff), { next: v => { this.vendors = v; ok(); }, error: fail }); break;
      case 'dues': this.list.run(forkJoin([this.api.dues(), this.api.advances()]), { next: ([d, a]) => { this.dues = d; this.advances = a; ok(); }, error: fail }); break;
      case 'margin': this.list.run(this.api.margin(this.from, this.to), { next: m => { this.margins = m; ok(); }, error: fail }); break;
      case 'tds': this.list.run(this.api.tds(this.from, this.to), { next: t => { this.tdsRows = t; ok(); }, error: fail }); break;
    }
  }

  // ---- add or change a vendor --------------------------------------------------------------------------------------

  add(dialog: TemplateRef<unknown>): void {
    this.open(null, dialog);
  }

  edit(v: VendorRow, dialog: TemplateRef<unknown>): void {
    this.open(v, dialog);
  }

  private open(v: VendorRow | null, dialog: TemplateRef<unknown>): void {
    this.formError = null;
    this.editing = v;
    this.form.reset({
      name: v?.name ?? '', category: v?.category ?? this.categories[0] ?? 'Other', contactName: v?.contactName ?? '', phone: v?.phone ?? '', email: v?.email ?? '',
      address: v?.address ?? '', gstin: v?.gstin ?? '', pan: v?.pan ?? '', notes: v?.notes ?? '', isActive: v?.isActive ?? true,
    });
    this.window = this.modal.open(dialog, { size: 'drawer', watchInputs: true });
  }

  /** Whether to say that the field is wrong: once it was left, or Save was pressed. */
  wrong(field: 'name' | 'category' | 'email' | 'gstin' | 'pan'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  save(): void {
    if (this.saving) { return; }
    this.formError = null;
    if (this.form.invalid) {
      this.form.markAllAsTouched();   // every field that is wrong says so; the cursor goes to the first (UiFocusInvalidDirective)
      return;
    }
    this.saving = true;
    const vendor = this.editing;
    const { isActive, ...typedIn } = this.form.getRawValue();
    const call: Observable<unknown> = vendor ? this.api.update(vendor.vendorId, { ...typedIn, isActive }) : this.api.create(typedIn);
    call.subscribe({
      next: () => { this.saving = false; this.window?.close(); this.toast.success(vendor ? 'Vendor saved' : 'Vendor added'); this.load(); },
      error: e => {
        this.saving = false;
        this.formError = apiErrorText(e, 'The vendor could not be saved.');
        this.cdr.markForCheck();
        setTimeout(() => document.querySelector('.vn-refused')?.scrollIntoView({ block: 'nearest' }));
      },
    });
  }

  download(report: VendorReport): void {
    this.api.csv(report, this.from, this.to).subscribe({
      next: blob => FileSaver.saveAs(blob, report === 'dues' || report === 'advances' ? `vendor_${report}_${localDay()}.csv` : `${report === 'tds' ? 'tds_payable' : 'event_margin'}_${this.from}_${this.to}.csv`),
      error: async e => this.toast.error('Not downloaded', await apiErrorTextAsync(e, 'The file could not be made.')),
    });
  }

  ageOf(day: string): number {
    return Math.max(0, Math.round((Date.parse(localDay()) - Date.parse(day.slice(0, 10))) / 86_400_000));
  }
}

function monthStart(): string {
  return localDay().slice(0, 8) + '01';
}
