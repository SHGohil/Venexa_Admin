import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { AgreementRow, DocumentLogRow, DocumentsService } from 'src/app/shared/services/documents.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

/** On a booking's payments page: the agreement from draft to signed, and every document emailed to the customer. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-event-documents',
  templateUrl: './event-documents.component.html',
  styleUrls: ['./event-documents.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class EventDocumentsComponent implements OnInit {
  private docs = inject(DocumentsService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the emailed documents on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  @Input({ required: true }) eventId!: number;
  @ViewChild('editDialog') editDialog!: TemplateRef<unknown>;

  agreements: AgreementRow[] = [];
  log: DocumentLogRow[] = [];
  loading = true;
  /** The agreements could not be loaded: "No agreement yet" and "Write the agreement" would have been wrong. */
  failed = false;
  busy = false;
  error: string | null = null;

  editing: AgreementRow | null = null;
  form = { title: '', body: '' };
  saving = false;

  ngOnInit(): void { this.load(); }

  get canManage(): boolean { return this.perm.has('agreements.manage'); }
  get hasOpen(): boolean { return this.agreements.some(a => a.status !== 'Void'); }

  load(): void {
    if (this.perm.has('agreements.view')) {
      this.failed = false;
      this.docs.agreements(this.eventId).subscribe({ next: a => { this.agreements = a; this.loading = false; this.cdr.markForCheck(); }, error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); } });
    } else { this.loading = false; }
    if (this.perm.has('documents.send')) {
      this.docs.log(this.eventId).subscribe({ next: l => { this.log = l; this.cdr.markForCheck(); }, error: () => {} });
    }
  }

  private fail(e: any, fallback: string): void {
    this.busy = false; this.saving = false;
    this.error = errorText(e, fallback);
    this.cdr.markForCheck();
  }

  create(): void {
    this.busy = true; this.error = null;
    this.docs.createAgreement(this.eventId).subscribe({
      next: () => { this.busy = false; this.toast.success('Draft written', 'Read it, change anything you like, then send it to the customer.'); this.load(); },
      error: e => this.fail(e, 'The agreement could not be written.'),
    });
  }

  edit(a: AgreementRow): void {
    this.error = null;
    this.docs.agreement(a.agreementId).subscribe({
      next: d => { this.editing = a; this.form = { title: d.agreement.title, body: d.body }; this.modal.open(this.editDialog, { size: 'lg', watchInputs: true }); this.cdr.markForCheck(); },
      error: e => this.fail(e, 'The agreement could not be opened.'),
    });
  }

  save(): void {
    if (!this.editing) { return; }
    this.saving = true;
    this.docs.editAgreement(this.editing.agreementId, this.form.title, this.form.body).subscribe({
      next: () => { this.saving = false; this.modal.dismissAll(); this.toast.success('Saved', 'The draft is updated.'); this.load(); },
      error: e => { this.fail(e, 'The agreement could not be saved.'); },
    });
  }

  send(a: AgreementRow): void {
    Swal.fire({
      title: 'Send this agreement to the customer?', text: 'The wording is frozen and shown on their booking page for signing. To change it later you have to void it and write a new one.',
      icon: 'question', showCancelButton: true, confirmButtonText: 'Send to customer',
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.docs.sendAgreement(a.agreementId).subscribe({ next: () => { this.toast.success('Sent', 'The customer can now sign it on their booking page.'); this.load(); }, error: e => this.fail(e, 'The agreement could not be sent.') });
    });
  }

  voidIt(a: AgreementRow): void {
    Swal.fire({ title: 'Void this agreement?', text: 'It stays on record but can no longer be signed.', input: 'text', inputLabel: 'Reason for voiding', inputAttributes: { maxlength: '300' }, icon: 'warning', showCancelButton: true, confirmButtonText: 'Void it', cancelButtonText: 'Keep it', customClass: { confirmButton: 'ui-swal-danger' },
      inputValidator: v => (v && v.trim() ? null : 'A reason is needed') }).then(r => {
      if (!r.isConfirmed) { return; }
      this.docs.voidAgreement(a.agreementId, String(r.value).trim()).subscribe({ next: () => { this.toast.success('Voided', 'You can write a new agreement now.'); this.load(); }, error: e => this.fail(e, 'The agreement could not be voided.') });
    });
  }

  recordSigned(a: AgreementRow): void {
    Swal.fire({ title: 'A signed paper copy is on file', text: 'The agreement is then marked as signed.', input: 'text', inputLabel: 'Name of the person who signed', inputAttributes: { maxlength: '100' }, showCancelButton: true, confirmButtonText: 'Record as signed',
      inputValidator: v => (v && v.trim().length >= 2 ? null : 'Enter the name (2 characters or more)') }).then(r => {
      if (!r.isConfirmed) { return; }
      this.docs.recordSignature(a.agreementId, String(r.value).trim()).subscribe({ next: () => { this.toast.success('Recorded', 'The agreement is marked as signed.'); this.load(); }, error: e => this.fail(e, 'The signature could not be recorded.') });
    });
  }

  kindLabel(k: string | null): string { return k === 'quote' ? 'Quotation' : k === 'invoice' ? 'Tax invoice' : k === 'receipt' ? 'Receipt' : k === 'agreement' ? 'Agreement' : k === 'creditnote' ? 'Credit note' : k === 'portallink' ? 'Customer link' : (k ?? 'Document'); }
  statusClass(s: string): string { return s === 'Signed' ? 'ed-good' : s === 'Sent' ? 'ed-mid' : s === 'Void' || s === 'Failed' ? 'ed-bad' : 'ed-faint'; }
}
