import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import * as FileSaver from 'file-saver';
import { AccountingHistoryRow, AccountingPreview, AccountingService } from 'src/app/shared/services/accounting.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';

function pad(n: number): string { return String(n).padStart(2, '0'); }
function iso(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

/** What goes to the accountant: pick the days, see what is in them, download a Tally file or a spreadsheet. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { apiErrorTextAsync } from 'src/app/shared/utils/api-error';
@Component({
  selector: 'app-accounting',
  templateUrl: './accounting.component.html',
  styleUrls: ['./accounting.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AccountingComponent implements OnInit {
  private api = inject(AccountingService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the earlier downloads on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  from = '';
  to = '';
  preview: AccountingPreview | null = null;
  history: AccountingHistoryRow[] = [];
  loading = false;
  private readonly check$ = new Latest();
  error: string | null = null;
  downloading: 'tally' | 'csv' | null = null;

  ngOnInit(): void {
    this.lastMonth();
    this.loadHistory();
  }

  // ---- the days ---------------------------------------------------------------------------------

  lastMonth(): void {
    const now = new Date();
    this.setRange(new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0));
  }

  thisMonth(): void {
    const now = new Date();
    this.setRange(new Date(now.getFullYear(), now.getMonth(), 1), now);
  }

  /** The Indian financial year runs April to March. */
  thisYear(): void {
    const now = new Date();
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    this.setRange(new Date(startYear, 3, 1), now);
  }

  private setRange(a: Date, b: Date): void {
    this.from = iso(a);
    this.to = iso(b);
    this.check();
  }

  get rangeValid(): boolean {
    return !!this.from && !!this.to && this.from <= this.to;
  }

  /** Nothing at all to export. A month with only credit notes or vendor entries used to count as empty and hid the download (review N-FE-1). */
  get empty(): boolean {
    const p = this.preview;
    return !!p && p.invoices + p.cancelledInvoices + p.receipts + p.payouts + (p.creditNotes ?? 0) + (p.vendorBills ?? 0) + (p.vendorPayments ?? 0) === 0;
  }

  // ---- loading -------------------------------------------------------------------------------------

  check(): void {
    if (!this.rangeValid) { this.check$.stop(); this.preview = null; this.error = this.from && this.to ? 'The end date is before the start date.' : null; this.cdr.markForCheck(); return; }
    this.loading = true;
    this.error = null;
    this.check$.run(this.api.preview(this.from, this.to), {   // the answer for the dates chosen last (review UI-9)
      next: p => { this.preview = p; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.preview = null; this.loading = false; this.error = this.message(e, 'These days could not be checked.'); this.cdr.markForCheck(); },
    });
  }

  private loadHistory(): void {
    this.api.history().subscribe({ next: h => { this.history = h; this.cdr.markForCheck(); } });
  }

  // ---- download -------------------------------------------------------------------------------------

  download(format: 'tally' | 'csv'): void {
    if (!this.rangeValid || this.downloading) { return; }
    this.downloading = format;
    this.error = null;
    this.api.download(this.from, this.to, format).subscribe({
      next: blob => {
        this.downloading = null;
        FileSaver.saveAs(blob, `accounts_${this.from.replace(/-/g, '')}_${this.to.replace(/-/g, '')}.${format === 'tally' ? 'xml' : 'csv'}`);
        this.toast.success('Downloaded', format === 'tally' ? 'Import this file in Tally (Import Data, Vouchers).' : 'Open the file in Excel.');
        this.loadHistory();
        this.check();
      },
      error: async e => {
        this.downloading = null;
        // an error body arrives as a blob here; read the API's own sentence out of it
        this.error = await apiErrorTextAsync(e, 'The file could not be made.');
        this.cdr.markForCheck();
      },
    });
  }

  downloadingGst: 'register' | 'summary' | null = null;

  downloadGst(report: 'register' | 'summary'): void {
    if (!this.rangeValid || this.downloadingGst) { return; }
    this.downloadingGst = report;
    this.error = null;
    this.api.gst(this.from, this.to, report).subscribe({
      next: blob => {
        this.downloadingGst = null;
        FileSaver.saveAs(blob, `gst_${report}_${this.from.replace(/-/g, '')}_${this.to.replace(/-/g, '')}.csv`);
        this.toast.success('Downloaded', 'Open the file in Excel.');
        this.cdr.markForCheck();
      },
      error: async e => {
        this.downloadingGst = null;
        this.error = await apiErrorTextAsync(e, 'The file could not be made.');
        this.cdr.markForCheck();
      },
    });
  }

  downloadingTds = false;
  downloadingEInvoices = false;

  downloadEInvoices(): void {
    if (!this.rangeValid || this.downloadingEInvoices) { return; }
    this.downloadingEInvoices = true;
    this.error = null;
    this.api.eInvoices(this.from, this.to).subscribe({
      next: blob => {
        this.downloadingEInvoices = false;
        FileSaver.saveAs(blob, `einvoices_${this.from.replace(/-/g, '')}_${this.to.replace(/-/g, '')}.json`);
        this.toast.success('Downloaded', 'Upload it with the IRP bulk tool or through your GSP.');
        this.cdr.markForCheck();
      },
      error: async e => {
        this.downloadingEInvoices = false;
        this.error = await apiErrorTextAsync(e, 'The file could not be made.', 1500);
        this.cdr.markForCheck();
      },
    });
  }

  downloadTds(): void {
    if (!this.rangeValid || this.downloadingTds) { return; }
    this.downloadingTds = true;
    this.error = null;
    this.api.tds(this.from, this.to).subscribe({
      next: blob => {
        this.downloadingTds = false;
        FileSaver.saveAs(blob, `tds_${this.from.replace(/-/g, '')}_${this.to.replace(/-/g, '')}.csv`);
        this.toast.success('Downloaded', 'Open the file in Excel.');
        this.cdr.markForCheck();
      },
      error: async e => {
        this.downloadingTds = false;
        this.error = await apiErrorTextAsync(e, 'The file could not be made.');
        this.cdr.markForCheck();
      },
    });
  }

  formatName(format: string): string {
    return format === 'tally' ? 'Tally file' : 'Spreadsheet';
  }

  private message(e: any, fallback: string): string {
    const body = e?.error;
    if (typeof body === 'string' && body.trim()) { return body; }
    return fallback;
  }
}
