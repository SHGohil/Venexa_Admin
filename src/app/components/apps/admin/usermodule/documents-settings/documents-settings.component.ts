import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { DocumentSettings, DocumentsService } from 'src/app/shared/services/documents.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { isWrong } from 'src/app/shared/validators/related-fields';

/** Email for documents, and the owner's own wording for the booking agreement. */
@Component({
  selector: 'app-documents-settings',
  templateUrl: './documents-settings.component.html',
  styleUrls: ['./documents-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class DocumentsSettingsComponent implements OnInit, HasUnsavedChanges {
  private docs = inject(DocumentsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  info: DocumentSettings | null = null;
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  readonly form = this.fb.group({
    emailEnabled: [false],
    emailFromName: ['', Validators.maxLength(100)],
    emailReplyTo: ['', [Validators.email, Validators.maxLength(200)]],
    requireAgreement: [true],
    agreementTemplate: ['', Validators.maxLength(8000)],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.docs.settings(true).subscribe({
      next: s => {
        this.info = s;
        this.form.reset({
          emailEnabled: s.emailEnabled, emailFromName: s.emailFromName ?? '', emailReplyTo: s.emailReplyTo ?? '',
          requireAgreement: s.requireAgreement, agreementTemplate: s.agreementTemplate ?? s.defaultAgreementTemplate,
        });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); },
    });
  }

  useSample(): void {
    if (this.info) { this.form.patchValue({ agreementTemplate: this.info.defaultAgreementTemplate }); this.form.markAsDirty(); }
  }

  get usingSample(): boolean {
    return !!this.info && (this.form.value.agreementTemplate ?? '').trim() === this.info.defaultAgreementTemplate.trim();
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving = true;
    this.docs.saveSettings({
      emailEnabled: !!v.emailEnabled, emailFromName: v.emailFromName ?? '', emailReplyTo: v.emailReplyTo ?? '', requireAgreement: !!v.requireAgreement,
      // the built-in sample is stored as "no template" so improvements to it reach everyone who never changed it
      agreementTemplate: this.usingSample ? '' : (v.agreementTemplate ?? ''),
    }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', 'New agreements use this wording.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(e, 'Please check the details.') });
        this.cdr.markForCheck();
      },
    });
  }
}
