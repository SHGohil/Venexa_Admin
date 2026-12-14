import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import * as FileSaver from 'file-saver';
import { Observable } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { forkJoin } from 'rxjs';
import { MarginRow, TdsPayableRow, VendorAdvanceRow, VendorBillRow, VendorReport, VendorRow, VendorsService, VendorWrite } from 'src/app/shared/services/vendors.service';
import { apiErrorText, apiErrorTextAsync } from 'src/app/shared/utils/api-error';
import { localDay } from 'src/app/shared/utils/local-day';
import { Latest } from 'src/app/shared/utils/latest';

type Tab = 'vendors' | 'dues' | 'margin' | 'tds';

/** One month's TDS under one section: what must be deposited, and by when. */
export interface TdsMonth { month: string; section: string; tds: number; payments: number; depositDue: string; }

/**
 * Vendors and what the venue spends on its events: the vendor list, what is still owed to them, each event's margin, and the TDS
 * kept back from vendors that must be deposited. Bills and payments are recorded on each booking.
 */
@Component({
  selector: 'app-vendors',
  templateUrl: './vendors.component.html',
  styleUrls: ['./vendors.component.scss'],
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorsComponent implements OnInit, OnDestroy {
  private readonly api = inject(VendorsService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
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
  form: (VendorWrite & { vendorId: number | null }) | null = null;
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
    this.api.options().subscribe({ next: o => { this.categories = o.categories; this.cdr.markForCheck(); }, error: () => undefined });
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab = tab;
    this.form = null;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = null;
    const fail = (e: unknown) => { this.loading = false; this.failed = apiErrorText(e, 'This list could not be loaded.'); this.cdr.markForCheck(); };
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

  add(): void {
    this.formError = null;
    this.form = { vendorId: null, name: '', category: this.categories[0] ?? 'Other', contactName: '', phone: '', email: '', address: '', gstin: '', pan: '', notes: '' };
  }

  edit(v: VendorRow): void {
    this.formError = null;
    this.form = { vendorId: v.vendorId, name: v.name, category: v.category, contactName: v.contactName, phone: v.phone, email: v.email, address: v.address,
      gstin: v.gstin, pan: v.pan, notes: v.notes, isActive: v.isActive };
  }

  save(): void {
    const f = this.form;
    if (!f || this.saving) { return; }
    if (!f.name.trim()) { this.formError = 'Give the vendor\'s name.'; return; }
    this.saving = true;
    this.formError = null;
    const { vendorId, ...body } = f;
    const call: Observable<unknown> = vendorId === null ? this.api.create(body) : this.api.update(vendorId, body);
    call.subscribe({
      next: () => { this.saving = false; this.form = null; this.toast.success(vendorId === null ? 'Vendor added' : 'Vendor saved'); this.load(); },
      error: e => { this.saving = false; this.formError = apiErrorText(e, 'The vendor could not be saved.'); this.cdr.markForCheck(); },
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
