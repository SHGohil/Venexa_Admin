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
import { ListAddress } from 'src/app/shared/utils/list-address';
import { isRefused, pageError } from 'src/app/shared/utils/page-error';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { usableEmail, usablePhone } from 'src/app/shared/validators/contact-fields';

type Tab = 'vendors' | 'dues' | 'margin' | 'tds';

// The API's own rules (VendorsController), in either case and with spaces around them: it stores them trimmed and in capitals.
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i;
/** The codes of Service/Gst.cs (IndianStates): the first two digits decide CGST and SGST or IGST on a bill (VEN-06, 1 Jan 2027). */
const STATE = /^(0[1-9]|1\d|2[0-4679]|3[0-8]|97)/;
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/i;
const typed = (control: AbstractControl | null): string => String(control?.value ?? '').trim();
const looksLike = (pattern: RegExp): ValidatorFn => control => (!typed(control) || pattern.test(typed(control)) ? null : { pattern: true });
const stateOfGstin: ValidatorFn = control => (GSTIN.test(typed(control)) && !STATE.test(typed(control)) ? { state: typed(control).slice(0, 2) } : null);
/**
 * A number or address is judged once its box was left or Save was pressed, not at the first character. The form itself always holds
 * what is typed: these boxes used to give their value only when left, so Enter saved the vendor without the last one (VEN-01, 1 Jan 2027).
 */
const onceLeft = (...rules: ValidatorFn[]): ValidatorFn => { const all = Validators.compose(rules)!; return control => (control.touched ? all(control) : null); };
/** What an older vendor was saved with stays as it is while it is not changed, as for a customer. */
const unless = (stored: () => string | null | undefined, rule: ValidatorFn): ValidatorFn => control => (typed(control) === (stored() ?? '') ? null : rule(control));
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
    this.typing = setTimeout(() => this.show(), 300);
  }
  ngOnDestroy(): void { clearTimeout(this.typing); }
  showOff = false;
  vendors: VendorRow[] = [];
  total = 0;
  /** The tab, the search, the dates and the page stay in the address, for Back, a reload and a shared link (VEN-10, 1 Jan 2027). */
  private readonly address = new ListAddress();
  /** The page of the open tab: vendors are paged by the API, the other lists here (VEN-09). Advances, a second list on its tab, have their own. */
  readonly pg = new ClientPage();
  readonly advancePg = new ClientPage();
  /** The vendor being changed; null while one is added. */
  editing: VendorRow | null = null;
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    category: ['', Validators.required],
    contactName: [''],
    phone: ['', onceLeft(unless(() => this.editing?.phone, usablePhone))],
    email: ['', onceLeft(unless(() => this.editing?.email, usableEmail))],
    gstin: ['', onceLeft(looksLike(GSTIN), stateOfGstin)],
    pan: ['', onceLeft(looksLike(PAN), panOfGstin)],
    panInoperative: [false],
    address: [''],
    notes: [''],
    isActive: [true],
  });
  private window: ModalRef | null = null;
  saving = false;
  formError: string | null = null;
  /** The other vendors with the GSTIN typed: allowed, but pointed out, and Save asks once more (VEN-05, 1 Jan 2027). */
  twins: string[] = [];
  askedAboutTwins = false;
  private twinsOf = '';
  private readonly twinCheck = new Latest();

  dues: VendorBillRow[] = [];
  /** Money paid to vendors with no bill against it yet. */
  advances: VendorAdvanceRow[] = [];
  margins: MarginRow[] = [];
  tdsRows: TdsPayableRow[] = [];
  private readonly usual = { from: monthStart(), to: localDay() };
  from = this.usual.from;
  to = this.usual.to;
  /** The days of the rows on the page: the file has these, also when other days were typed since (VEN-08, 1 Jan 2027). */
  private shown = { ...this.usual };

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
    this.form.controls.gstin.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.controls.pan.updateValueAndValidity();
      if (this.gstinTyped !== this.twinsOf) { this.forgetTwins(); }
    });
    this.tab = this.tabs.find(t => t.value === this.address.text('tab'))?.value ?? 'vendors';
    this.search = this.address.text('q');
    this.showOff = this.address.text('off') === '1';
    this.from = this.address.day('from') || this.usual.from;
    this.to = this.address.day('to') || this.usual.to;
    this.pg.page = this.address.page;
    this.loadCategories();
    this.load();
  }

  private remember(toTop: boolean): void {
    const vendors = this.tab === 'vendors', dated = this.tab === 'margin' || this.tab === 'tds';
    const other = dated && (this.from !== this.usual.from || this.to !== this.usual.to);
    this.address.remember({
      tab: vendors ? null : this.tab, q: vendors ? this.search.trim() : null, off: vendors && this.showOff ? '1' : null,
      from: other ? this.from : null, to: other ? this.to : null, page: this.pg.page,
    }, toTop);
  }

  /** Another page of the open tab: vendors come from the API, the other lists are already here. */
  turn(page: number): void {
    this.pg.page = page;
    if (this.tab === 'vendors') { this.load(true); } else { this.remember(true); }
  }

  size(rows: number): void {
    this.pg.setSize(rows);
    if (this.tab === 'vendors') { this.load(); } else { this.remember(false); }
  }

  /** Another search, tick or period starts at the first page. */
  show(): void {
    this.pg.reset();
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
    clearTimeout(this.typing);
    this.tab = tab;
    this.advancePg.reset();
    this.show();
  }

  load(toTop = false): void {
    this.failed = null;
    if ((this.tab === 'margin' || this.tab === 'tds') && (!this.from || !this.to)) {
      this.list.stop();
      this.loading = false;
      this.refused = true;
      this.failed = 'Choose the first and last day.';
      return;
    }
    this.loading = true;
    this.remember(toTop);
    const days = { from: this.from, to: this.to };
    const fail = (e: unknown) => { this.loading = false; this.failed = pageError(e); this.refused = isRefused(e); this.cdr.markForCheck(); };
    const ok = () => { this.loading = false; this.cdr.markForCheck(); };
    // one answer at a time, for the tab, search and dates asked for last (review UI-9)
    switch (this.tab) {
      case 'vendors': this.list.run(this.api.page(this.search.trim(), this.showOff, this.pg.page, this.pg.size), {
        next: v => {
          this.vendors = v.items;
          this.total = v.total;
          // the address, or a vendor just switched off, can leave a page the list no longer has: the last one is shown instead
          if (!v.items.length && v.total && this.pg.page > 1) { this.pg.page = Math.min(this.pg.page - 1, Math.ceil(v.total / this.pg.size)); this.load(); return; }
          ok();
        }, error: fail,
      }); break;
      case 'dues': this.list.run(forkJoin([this.api.dues(), this.api.advances()]), { next: ([d, a]) => { this.dues = d; this.advances = a; ok(); }, error: fail }); break;
      case 'margin': this.list.run(this.api.margin(this.from, this.to), { next: m => { this.margins = m; this.shown = days; ok(); }, error: fail }); break;
      case 'tds': this.list.run(this.api.tds(this.from, this.to), { next: t => { this.tdsRows = t; this.shown = days; ok(); }, error: fail }); break;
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
    this.twinCheck.stop();
    this.forgetTwins();
    this.form.reset({
      name: v?.name ?? '', category: v?.category ?? this.categories[0] ?? 'Other', contactName: v?.contactName ?? '', phone: v?.phone ?? '', email: v?.email ?? '',
      address: v?.address ?? '', gstin: v?.gstin ?? '', pan: v?.pan ?? '', panInoperative: v?.panInoperative ?? false, notes: v?.notes ?? '', isActive: v?.isActive ?? true,
    });
    this.window = this.modal.open(dialog, { size: 'drawer', watchInputs: true });
  }

  /** Whether to say that the field is wrong: once it was left, or Save was pressed. */
  wrong(field: 'name' | 'category' | 'phone' | 'email' | 'gstin' | 'pan'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  /** A box was left: now it may say that it is wrong. */
  left(field: 'phone' | 'email' | 'gstin' | 'pan'): void {
    this.form.controls[field].markAsTouched();
    this.form.controls[field].updateValueAndValidity();
    if (field === 'gstin') { this.lookForTwins(); }
  }

  private get gstinTyped(): string { return typed(this.form.controls.gstin).toUpperCase(); }

  private forgetTwins(): void {
    this.twins = [];
    this.twinsOf = '';
    this.askedAboutTwins = false;
  }

  /** Asks which other vendors have the GSTIN typed, unless that is known, then goes on. */
  private lookForTwins(then: () => void = () => undefined): void {
    const gstin = this.gstinTyped;
    if (!GSTIN.test(gstin) || !STATE.test(gstin) || gstin === this.editing?.gstin || gstin === this.twinsOf) { then(); return; }
    const known = (names: string[]) => { this.twinsOf = gstin; this.twins = names; then(); this.cdr.markForCheck(); };
    // the API does not refuse a shared GSTIN, so a check that fails does not stop the vendor either
    this.twinCheck.run(this.api.sameGstin(gstin, this.editing?.vendorId ?? null), { next: known, error: () => known([]) });
  }

  save(): void {
    if (this.saving) { return; }
    this.formError = null;
    this.form.markAllAsTouched();   // every field that is wrong says so; the cursor goes to the first (UiFocusInvalidDirective)
    for (const name of ['phone', 'email', 'gstin', 'pan'] as const) { this.form.controls[name].updateValueAndValidity(); }
    if (this.form.invalid) { return; }
    this.saving = true;
    this.lookForTwins(() => {
      if (this.twins.length && !this.askedAboutTwins) {
        this.askedAboutTwins = true;
        this.saving = false;
        setTimeout(() => document.querySelector('.vn-twins')?.scrollIntoView({ block: 'nearest' }));
        return;
      }
      this.send();
    });
  }

  private send(): void {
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
    const { from, to } = this.shown;
    this.api.csv(report, from, to).subscribe({
      next: blob => FileSaver.saveAs(blob, report === 'dues' || report === 'advances' ? `vendor_${report}_${localDay()}.csv` : `${report === 'tds' ? 'tds_payable' : 'event_margin'}_${from}_${to}.csv`),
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
