import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, Input, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { InvoiceDetail } from 'src/app/shared/services/billing.service';
import { CreditLineWrite, CreditNotePreview, CreditNoteRow, CreditNotesService } from 'src/app/shared/services/credit-notes.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';

function errorText(e: any, fallback: string): string {
  const body = e?.error;
  if (typeof body === 'string' && body.trim()) { return body; }
  return body?.errors ? String(Object.values(body.errors).flat().join(' ')) : fallback;
}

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
  @ViewChild('issueDialog') issueDialog!: TemplateRef<unknown>;

  readonly gstRates = [0, 0.25, 3, 5, 12, 18, 28];
  notes: CreditNoteRow[] = [];
  reason = '';
  rows: Row[] = [];
  preview: CreditNotePreview | null = null;
  previewError: string | null = null;
  saving = false;
  error: string | null = null;

  private readonly changed$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.changed$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshPreview());
  }

  ngOnInit(): void { this.load(); }

  get credited(): number { return this.notes.reduce((s, n) => s + n.total, 0); }
  get remaining(): number { return Math.max(this.invoice.total - this.credited, 0); }
  get canIssue(): boolean { return this.perm.has('invoices.credit') && this.invoice.status === 'Issued' && this.remaining > 0; }

  load(): void {
    this.api.forInvoice(this.invoice.invoiceId).subscribe({ next: n => { this.notes = n; this.cdr.markForCheck(); }, error: () => {} });
  }

  // ---- issuing -----------------------------------------------------------------------------------------

  open(): void {
    this.reason = '';
    this.preview = null;
    this.previewError = null;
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

  touch(): void { this.changed$.next(); }

  private get active(): CreditLineWrite[] {
    return this.rows.filter(r => Number(r.quantity) > 0).map(r => ({
      description: r.description, sacCode: r.sacCode, unit: r.unit, quantity: Number(r.quantity), unitPrice: Number(r.unitPrice) || 0,
      discountPercent: Number(r.discountPercent) || 0, gstRate: Number(r.gstRate),
    }));
  }

  get canSave(): boolean {
    return !this.saving && this.reason.trim().length > 0 && !!this.preview && this.preview.fits && this.preview.totals.total > 0;
  }

  private refreshPreview(): void {
    const lines = this.active;
    if (!lines.length) { this.preview = null; this.previewError = null; this.cdr.markForCheck(); return; }
    this.api.preview(this.invoice.invoiceId, lines).subscribe({
      next: p => { this.preview = p; this.previewError = null; this.cdr.markForCheck(); },
      error: e => { this.preview = null; this.previewError = errorText(e, 'These figures could not be worked out.'); this.cdr.markForCheck(); },
    });
  }

  save(): void {
    if (!this.canSave) { return; }
    this.saving = true;
    this.error = null;
    this.api.issue(this.invoice.invoiceId, this.reason.trim(), this.active).subscribe({
      next: r => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Credit note issued', `${r.note.number} takes ₹${r.note.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })} off this invoice.`);
        this.load();
      },
      error: e => { this.saving = false; this.error = errorText(e, 'The credit note could not be issued.'); this.cdr.markForCheck(); },
    });
  }
}
