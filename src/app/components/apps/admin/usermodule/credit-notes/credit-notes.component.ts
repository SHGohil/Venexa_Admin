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
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';

/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

interface Row {
  description: string;
  sacCode: string | null;
  unit: string | null;
  quantity: number;
  unitPrice: number | null;
  discountPercent: number;
  gstRate: number;
  /** A line copied from the invoice (its price and tax are fixed; only how much of it to credit changes) or one typed in. */
  fromInvoice: boolean;
  /** What the invoice had of it, and how much of that is not credited yet (CN-02). */
  invoiced: number;
  left: number;
}

type Box = 'description' | 'quantity' | 'unitPrice' | 'discountPercent';

const given = (value: unknown): boolean => value !== null && value !== undefined && value !== '';
/** More decimals than the API keeps. */
const finerThan = (value: number, places: number): boolean => Math.abs(value * 10 ** places - Math.round(value * 10 ** places)) > 1e-6;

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
    this.tried = false;
    // every invoice line is offered, at nothing credited; raise the quantity of what is being credited
    this.rows = this.invoice.lines.map(l => ({
      description: l.description, sacCode: l.sacCode ?? null, unit: l.unit ?? null, quantity: 0, unitPrice: l.unitPrice,
      discountPercent: l.discountPercent, gstRate: l.gstRate, fromInvoice: true, invoiced: l.quantity, left: l.quantity,
    }));
    const rows = this.rows;
    this.api.left(this.invoice.invoiceId).subscribe({
      next: left => { left.forEach((n, i) => { if (rows[i]?.fromInvoice) { rows[i].left = n; } }); this.touch(); this.cdr.markForCheck(); },
      error: () => undefined,   // the API still refuses too many
    });
    this.modal.open(this.issueDialog, { size: 'xl', watchInputs: true });
  }

  addLine(): void {
    const gstRate = this.invoice.lines[0]?.gstRate ?? 18;
    this.rows.push({ description: '', sacCode: this.sacCodes(gstRate)[0] ?? null, unit: null, quantity: 1, unitPrice: null, discountPercent: 0, gstRate, fromInvoice: false, invoiced: 0, left: 1_000_000 });
    this.tried = false;
    this.touch();
  }

  /** The SAC codes the invoice charged at a GST rate. A line typed in takes one of them, or the GST summary cannot place it (CN-01). */
  sacCodes(gstRate: number): string[] {
    return [...new Set(this.invoice.lines.filter(l => l.gstRate === Number(gstRate) && l.sacCode).map(l => l.sacCode!))];
  }

  rateChosen(row: Row): void {
    const codes = this.sacCodes(row.gstRate);
    if (!row.sacCode || !codes.includes(row.sacCode)) { row.sacCode = codes[0] ?? null; }
    this.touch();
  }

  /** Issue was pressed: what is still missing is named only from then on, a wrong figure at once (CN-03, CN-04). */
  tried = false;

  /** What is wrong in a box, or ''. A wrong quantity used to be left out without a word, and the API named lines by a number of its own. */
  private mistake(r: Row, box: Box): string {
    if (r.fromInvoice && box !== 'quantity') { return ''; }
    if (box === 'description') { return r.description.trim() ? '' : 'Say what is being credited, or remove this line.'; }
    const text = r[box], value = Number(text);
    if (box === 'quantity') {
      if (value < 0) { return 'The quantity cannot be less than 0.'; }
      if (!r.fromInvoice && !value) { return 'Enter the quantity, or remove this line.'; }
      if (finerThan(value, 3)) { return 'At most 3 decimals.'; }
      if (value <= r.left) { return ''; }
      if (!r.fromInvoice) { return 'The quantity is too large.'; }
      return r.left === r.invoiced ? `The invoice had only ${r.invoiced}.` : r.left ? `Only ${r.left} left to credit.` : 'All of it is credited already.';
    }
    if (box === 'discountPercent') { return value < 0 || value > 100 ? '0 to 100.' : finerThan(value, 2) ? 'At most 2 decimals.' : ''; }
    return value < 0 ? 'The rate cannot be less than 0.' : !value ? 'Enter the rate.' : value > 100_000_000 ? 'The rate is too large.' : finerThan(value, 2) ? 'At most 2 decimals.' : '';
  }

  /** The message under a box, which is red exactly then. */
  wrong(r: Row, box: Box): string {
    const missing = box === 'description' || (!r.fromInvoice && box !== 'discountPercent' && !(given(r[box]) && Number(r[box])));
    return this.tried || !missing ? this.mistake(r, box) : '';
  }

  /** Something in the lines is wrong or missing, so there are no figures to show. */
  get unfinished(): boolean {
    return this.rows.some(r => (['description', 'quantity', 'unitPrice', 'discountPercent'] as Box[]).some(box => this.mistake(r, box)));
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

  get anyQuantity(): boolean { return this.active.length > 0; }

  get canSave(): boolean {
    return !this.saving && this.reason.trim().length > 0 && !!this.preview && this.preview.fits && this.preview.totals.total > 0
      && this.previewedFor !== null && this.previewedFor === JSON.stringify(this.active);
  }

  /** Issue waits, with the reason on screen: it is being sent, its figures are being worked out, or they do not fit the invoice. */
  get waits(): boolean {
    return this.saving || (!this.canSave && !this.unfinished && !!this.reason.trim() && this.active.length > 0);
  }

  private refreshPreview(): void {
    const lines = this.active;
    const seq = ++this.previewSeq;
    if (!lines.length || this.unfinished) { this.preview = null; this.previewError = null; this.previewedFor = null; this.cdr.markForCheck(); return; }
    const key = JSON.stringify(lines);
    this.api.preview(this.invoice.invoiceId, lines).subscribe({
      next: p => {
        if (seq !== this.previewSeq) { return; }
        this.preview = p; this.previewError = null; this.previewedFor = key; this.cdr.markForCheck();
      },
      error: e => {
        if (seq !== this.previewSeq) { return; }
        this.preview = null; this.previewedFor = null; this.previewError = this.asNumbered(errorText(e, 'These figures could not be worked out.')); this.cdr.markForCheck();
      },
    });
  }

  /** The API counts only the lines it was sent: "Line 1" can be the fourth on screen (CN-04). */
  private asNumbered(text: string): string {
    const sent = this.rows.map((r, i) => ({ r, i })).filter(x => Number(x.r.quantity) > 0);
    return text.replace(/^Line (\d+)\b/, (all, n) => sent[n - 1] ? `Line ${sent[n - 1].i + 1}` : all);
  }

  save(): void {
    if (this.waits) { return; }
    if (!this.canSave) {
      this.tried = true;
      this.cdr.markForCheck();
      goToFirstMistake();
      return;
    }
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
      error: e => { this.saving = false; this.error = this.asNumbered(errorText(e, 'The credit note could not be issued.')); this.cdr.markForCheck(); },
    });
  }
}
