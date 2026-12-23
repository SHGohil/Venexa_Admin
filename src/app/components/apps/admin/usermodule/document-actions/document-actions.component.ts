import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, TemplateRef, ViewChild, inject } from '@angular/core';
import * as FileSaver from 'file-saver';
import { DocumentDraft, DocumentKind, DocumentsService } from 'src/app/shared/services/documents.service';
import { ModalRef, ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText, apiErrorTextAsync } from 'src/app/shared/utils/api-error';

/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

/** "Download PDF" and "Email to customer" for one quote, invoice, receipt or agreement. */
@Component({
  selector: 'app-document-actions',
  templateUrl: './document-actions.component.html',
  styleUrls: ['./document-actions.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class DocumentActionsComponent {
  private docs = inject(DocumentsService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  @Input({ required: true }) kind!: DocumentKind;
  @Input({ required: true }) id!: number;

  /** The words shown in the dialog: "quote", "invoice"... */
  @Input() label = 'document';
  /** The document's own number (INV/2026-27/0012), used for the file name: the customer and the accountant know it, not the id. */
  @Input() number: string | null | undefined = null;

  @ViewChild('mailDialog') mailDialog!: TemplateRef<unknown>;

  downloading = false;
  draft: DocumentDraft | null = null;
  loadingDraft = false;
  sending = false;
  error: string | null = null;
  result: { status: string; error: string | null } | null = null;
  form = { to: '', subject: '', message: '' };

  download(): void {
    if (this.downloading) { return; }
    this.downloading = true;
    this.docs.pdf(this.kind, this.id).subscribe({
      next: blob => {
        this.downloading = false;
        const name = this.number ? this.number.replace(/[\\/:*?"<>|\s]+/g, '-') : `${this.label.replace(/\s+/g, '_')}_${this.id}`;
        FileSaver.saveAs(blob, `${name}.pdf`);
        this.cdr.markForCheck();
      },
      error: async e => {
        this.downloading = false;
        this.cdr.markForCheck();
        Swal.fire({ icon: 'error', title: 'Could not download', text: await apiErrorTextAsync(e, 'The PDF could not be made. Please try again.') });
      },
    });
  }

  /** The open email dialog (G-24: it asks before throwing away an edited email, never after one was sent). */
  private ref: ModalRef | null = null;

  openEmail(): void {
    this.draft = null;
    this.error = null;
    this.result = null;
    this.loadingDraft = true;
    this.ref = this.modal.open(this.mailDialog, { size: 'md', watchInputs: true });
    this.docs.draft(this.kind, this.id).subscribe({
      next: d => {
        this.draft = d;
        this.form = { to: d.to ?? '', subject: d.subject, message: d.message };
        this.loadingDraft = false;
        this.cdr.markForCheck();
      },
      error: e => { this.loadingDraft = false; this.error = errorText(e, 'The email could not be prepared.'); this.cdr.markForCheck(); },
    });
  }

  get canSend(): boolean {
    return !!this.draft && this.draft.emailEnabled && this.draft.emailReady && !this.draft.problem && !this.sending && !this.result
      && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.form.to.trim()) && this.form.subject.trim().length > 0 && this.form.message.trim().length > 0;
  }

  send(): void {
    if (!this.canSend) { return; }
    this.sending = true;
    this.error = null;
    this.docs.send({ kind: this.kind, id: this.id, to: this.form.to.trim(), toName: this.draft?.toName, subject: this.form.subject.trim(), message: this.form.message.trim() }).subscribe({
      next: r => { this.sending = false; this.result = r; this.ref?.markSaved(); if (r.status === 'Sent') { this.toast.success('Email sent', `The ${this.label} was emailed to ${this.form.to.trim()}.`); } this.cdr.markForCheck(); },
      error: e => { this.sending = false; this.error = errorText(e, 'The email could not be sent.'); this.cdr.markForCheck(); },
    });
  }
}
