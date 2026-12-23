import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, Input, OnInit, Output, TemplateRef, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { InvoiceDetail } from 'src/app/shared/services/billing.service';
import { CreditLineWrite, CreditNotePreview, CreditNoteRow, CreditNotesService } from 'src/app/shared/services/credit-notes.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { newRequestId } from 'src/app/shared/utils/request-id';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

interface Row {
  description: string;
  sacCode: string | null;
  unit: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  /** A line copied from the invoice (its price and tax are fixed; only how much of it to credit changes) or one typed in. */
  fromInvoice: boolean;
  maxQuantity: number;
}

/** On an invoice: the credit notes issued against it, and a dialog to issue another. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-credit-notes',
  templateUrl: './credit-notes.component.html',
  styleUrls: ['./credit-notes.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CreditNotesComponent implements OnInit {
  private api = inject(CreditNotesService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the credit notes on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  @Input({ required: true }) invoice!: InvoiceDetail;
  /** A credit note was issued: the page around it reloads its figures, or "Left to pay" stayed as before it (review N-FE-6). */
  @Output() issued = new EventEmitter<CreditNoteRow>();
  @ViewChild('issueDialog') issueDialog!: TemplateRef<unknown>;

  readonly gstRates = [0, 0.25, 3, 5, 12, 18, 28];
  notes: CreditNoteRow[] = [];
  reason = '';
  rows: Row[] = [];
  preview: CreditNotePreview | null = null;
  previewError: string | null = null;
  /** The lines the preview on screen was worked out for. Issue sends only those, so it never issues figures nobody saw (UI-3). */
  private previewedFor: string | null = null;
  /** Bumped by every preview request, so a slow older answer cannot replace a newer one (UI-3). */
  private previewSeq = 0;
  /** The list could not be read: the sums below it are not shown as fact (UI-3). */
  loadFailed = false;
  saving = false;
  error: string | null = null;

  private readonly changed$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.changed$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshPreview());
  }

  ngOnInit(): void { this.load(); }

  /**
   * Added up in paise: summed as floats, three notes could leave ₹0.000000001 "left to credit", which showed as ₹0.00 and kept the
   * New credit note button on (review N-FE-30 to N-FE-37).
   */
  get credited(): number { return this.notes.reduce((s, n) => s + Math.round(n.total * 100), 0) / 100; }
  get remaining(): number { return Math.max(Math.round(this.invoice.total * 100) - Math.round(this.credited * 100), 0) / 100; }
  get canIssue(): boolean { return this.perm.has('invoices.credit') && this.invoice.status === 'Issued' && this.remaining > 0 && !this.loadFailed; }

  load(): void {
    this.api.forInvoice(this.invoice.invoiceId).subscribe({
      next: n => { this.notes = n; this.loadFailed = false; this.cdr.markForCheck(); },
      error: () => { this.loadFailed = true; this.cdr.markForCheck(); },
    });
  }

  // ---- issuing -----------------------------------------------------------------------------------------

  /** One id per opened dialog: Issue clicked again after a lost answer gets back the note already issued, not a second one (review N-FE-7). */
  private requestId = newRequestId();

  open(): void {
    this.requestId = newRequestId();
    this.reason = '';
    this.preview = null;
    this.previewError = null;
    this.previewedFor = null;
    this.error = null;
    // every invoice line is offered, at nothing credited; raise the quantity of what is being credited
    this.rows = this.invoice.lines.map(l => ({
      description: l.description, sacCode: l.sacCode ?? null, unit: l.unit ?? null, quantity: 0, unitPrice: l.unitPrice,
      discountPercent: l.discountPercent, gstRate: l.gstRate, fromInvoice: true, maxQuantity: l.quantity,
    }));
    this.modal.open(this.issueDialog, { size: 'lg', watchInputs: true });
  }

  addLine(): void {
    this.rows.push({ description: '', sacCode: null, unit: null, quantity: 1, unitPrice: 0, discountPercent: 0, gstRate: this.invoice.lines[0]?.gstRate ?? 18, fromInvoice: false, maxQuantity: 100000 });
    this.touch();
  }

  removeLine(i: number): void { this.rows.splice(i, 1); this.touch(); }

  touch(): void {
    // What is on screen no longer matches the preview until the new one arrives, so Issue waits for it.
    this.previewedFor = null;
    this.changed$.next();
  }

  private get active(): CreditLineWrite[] {
    return this.rows.filter(r => Number(r.quantity) > 0).map(r => ({
      description: r.description, sacCode: r.sacCode, unit: r.unit, quantity: Number(r.quantity), unitPrice: Number(r.unitPrice) || 0,
      discountPercent: Number(r.discountPercent) || 0, gstRate: Number(r.gstRate),
    }));
  }

  get canSave(): boolean {
    return !this.saving && this.reason.trim().length > 0 && !!this.preview && this.preview.fits && this.preview.totals.total > 0
      && this.previewedFor !== null && this.previewedFor === JSON.stringify(this.active);
  }

  private refreshPreview(): void {
    const lines = this.active;
    const seq = ++this.previewSeq;
    if (!lines.length) { this.preview = null; this.previewError = null; this.previewedFor = null; this.cdr.markForCheck(); return; }
    const key = JSON.stringify(lines);
    this.api.preview(this.invoice.invoiceId, lines).subscribe({
      next: p => {
        if (seq !== this.previewSeq) { return; }
        this.preview = p; this.previewError = null; this.previewedFor = key; this.cdr.markForCheck();
      },
      error: e => {
        if (seq !== this.previewSeq) { return; }
        this.preview = null; this.previewedFor = null; this.previewError = errorText(e, 'These figures could not be worked out.'); this.cdr.markForCheck();
      },
    });
  }

  save(): void {
    if (!this.canSave) { return; }
    this.saving = true;
    this.error = null;
    this.api.issue(this.invoice.invoiceId, this.reason.trim(), this.active, this.requestId).subscribe({
      next: r => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Credit note issued', `${r.note.number} takes ₹${r.note.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })} off this invoice.`);
        this.load();
        this.issued.emit(r.note);
      },
      error: e => { this.saving = false; this.error = errorText(e, 'The credit note could not be issued.'); this.cdr.markForCheck(); },
    });
  }
}
