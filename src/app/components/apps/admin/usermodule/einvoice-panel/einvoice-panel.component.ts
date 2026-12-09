import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as FileSaver from 'file-saver';
import { BillingService, EInvoiceKind, EInvoiceStatus } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';

/**
 * E-invoicing for one invoice or credit note: while its IRN is pending, download it as the IRP's JSON (typing in what the
 * customer's address lacks) and record the IRP's answer; once registered, show the IRN. The API checks every answer.
 */
@Component({
  selector: 'app-einvoice-panel',
  templateUrl: './einvoice-panel.component.html',
  styleUrls: ['./einvoice-panel.component.scss'],
  imports: [DatePipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EInvoicePanelComponent {
  @Input({ required: true }) kind!: EInvoiceKind;
  @Input({ required: true }) id!: number;
  @Input({ required: true }) number!: string;
  @Input() status: EInvoiceStatus | undefined;
  @Input() irn: string | null | undefined;
  @Input() ackNumber: string | null | undefined;
  @Input() ackDate: string | null | undefined;
  /** May record the IRP's answer (invoices.issue for an invoice, invoices.credit for a credit note). */
  @Input() canRecord = false;
  @Output() recorded = new EventEmitter<void>();

  private readonly billing = inject(BillingService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  downloading = false;
  problem: string | null = null;
  /** The address lacks a PIN code or place: ask for them. */
  askAddress = false;
  pin = '';
  place = '';

  recording = false;
  saving = false;
  error: string | null = null;
  pasted = '';
  answer = { irn: '', ackNumber: '', ackDate: '', signedQrCode: '' };

  get what(): string { return this.kind === 'Invoices' ? 'invoice' : 'credit note'; }

  download(): void {
    if (this.downloading) { return; }
    this.downloading = true;
    this.problem = null;
    this.billing.eInvoiceJson(this.kind, this.id, this.pin, this.place).subscribe({
      next: blob => {
        this.downloading = false;
        FileSaver.saveAs(blob, `EInvoice_${this.number.replace(/[^A-Za-z0-9-]/g, '_')}.json`);
        this.toast.success('Downloaded', 'Upload it on the IRP or through your GSP.');
        this.cdr.markForCheck();
      },
      error: async e => {
        this.downloading = false;
        const text = e?.error instanceof Blob ? (await e.error.text()).replace(/^"|"$/g, '') : null;
        this.problem = text && text.length < 1500 ? text : 'The e-invoice could not be made.';
        this.askAddress = this.askAddress || /PIN code|city or town/.test(this.problem);
        this.cdr.markForCheck();
      },
    });
  }

  openRecord(): void {
    this.recording = true;
    this.error = null;
    this.pasted = '';
    this.answer = { irn: '', ackNumber: '', ackDate: '', signedQrCode: '' };
  }

  /** Fills the fields from the IRP's answer pasted whole (its JSON: Irn, AckNo, AckDt, SignedQRCode, at any depth). */
  readPasted(): void {
    const text = this.pasted.trim();
    if (!text) { return; }
    let found: Record<string, unknown> | null = null;
    try {
      const walk = (node: unknown): void => {
        if (found || node == null || typeof node !== 'object') { return; }
        const keys = Object.keys(node as object);
        if (keys.some(k => k.toLowerCase() === 'irn')) { found = node as Record<string, unknown>; return; }
        Object.values(node as object).forEach(walk);
      };
      walk(JSON.parse(text));
    } catch {
      this.error = 'That is not the IRP\'s answer. Paste its JSON, or fill in the fields below.';
      return;
    }
    if (!found) { this.error = 'No IRN was found in what was pasted.'; return; }
    const get = (name: string): string => {
      const key = Object.keys(found!).find(k => k.toLowerCase() === name.toLowerCase());
      const value = key ? found![key] : null;
      return value == null ? '' : String(value);
    };
    this.answer = {
      irn: get('Irn'),
      ackNumber: get('AckNo'),
      ackDate: get('AckDt').replace(' ', 'T').slice(0, 16),
      signedQrCode: get('SignedQRCode'),
    };
    this.error = null;
  }

  save(): void {
    if (this.saving) { return; }
    const a = this.answer;
    if (!a.irn.trim() || !a.ackNumber.trim() || !a.signedQrCode.trim()) {
      this.error = 'Fill in the IRN, the acknowledgement number and the signed QR code.';
      return;
    }
    this.saving = true;
    this.error = null;
    this.billing.recordIrn(this.kind, this.id, { irn: a.irn.trim(), ackNumber: a.ackNumber.trim(), ackDate: a.ackDate || null, signedQrCode: a.signedQrCode.trim() }).subscribe({
      next: () => {
        this.saving = false;
        this.recording = false;
        this.toast.success('IRN recorded', `It is printed on the ${this.what} from now on.`);
        this.recorded.emit();
        this.cdr.markForCheck();
      },
      error: e => {
        this.saving = false;
        this.error = typeof e?.error === 'string' && e.error.length < 500 ? e.error : 'The IRN could not be recorded.';
        this.cdr.markForCheck();
      },
    });
  }
}
