import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { PublicEnquiryService } from 'src/app/shared/services/public-enquiry.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';

/** The owner's switch for the public enquiry page: on or off, which venues it shows, and who is told when an enquiry arrives. */
@Component({
  selector: 'app-public-enquiry-settings',
  templateUrl: './public-enquiry-settings.component.html',
  styleUrls: ['./public-enquiry-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PublicEnquirySettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(PublicEnquiryService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  venues: { venueId: number; venueName: string }[] = [];
  chosen = new Set<number>();
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = '';
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    enabled: [false],
    intro: ['', Validators.maxLength(1000)],
    alertPhones: ['', Validators.maxLength(400)],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.api.venues().subscribe({ next: v => { this.venues = v; this.cdr.markForCheck(); } });
    this.api.settings(true).subscribe({
      next: s => {
        this.chosen = new Set(s.venueIds);
        this.form.reset({ enabled: s.enabled, intro: s.intro ?? '', alertPhones: s.alertPhones ?? '' });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => { this.loading = false; this.failed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** The address of the public page on this site. */
  get pageUrl(): string {
    return `${window.location.origin}${window.location.pathname}#/enquire`;
  }

  get embedCode(): string {
    return `<iframe src="${this.pageUrl}" title="Enquire about a date" style="width:100%;max-width:720px;height:1100px;border:0" loading="lazy"></iframe>`;
  }

  toggle(id: number): void {
    if (this.chosen.has(id)) { this.chosen.delete(id); } else { this.chosen.add(id); }
    this.form.markAsDirty();   // a venue ticked or unticked is a change too: leaving used to drop it without a warning
  }

  copy(text: string): void {
    navigator.clipboard?.writeText(text).then(() => this.toast.success('Copied', 'Paste it where you want it.'), () => {});
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving = true;
    this.api.saveSettings({ enabled: !!v.enabled, venueIds: [...this.chosen], intro: v.intro || null, alertPhones: v.alertPhones || null }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', v.enabled ? 'The enquiry page is on.' : 'The enquiry page is off.'); this.cdr.markForCheck(); },
      error: error => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please check the details.') });
        this.cdr.markForCheck();
      },
    });
  }
}
