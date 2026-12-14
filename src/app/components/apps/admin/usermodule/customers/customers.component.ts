import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { CustomerDetail, CustomerRow, CustomersService } from 'src/app/shared/services/customers.service';
import { ConsentRow, PrivacyService } from 'src/app/shared/services/privacy.service';
import * as FileSaver from 'file-saver';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { Router } from '@angular/router';

/** The Customers screen: find a customer, see everything they have booked, correct their details. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
@Component({
  selector: 'app-customers',
  templateUrl: './customers.component.html',
  styleUrls: ['./customers.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CustomersComponent implements OnInit {
  private customers = inject(CustomersService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);
  private readonly router = inject(Router);

  /** A booking of this customer, on its own page (the drawer listed them with no way in: review, UI improvement 8). */
  openBooking(eventsId: number): void {
    if (!this.perm.has('events.view')) { return; }
    this.modal.dismissAll();
    this.router.navigate(['/bookings', eventsId]);
  }

  /** New Enquiry with this customer's name and number filled in. */
  newEnquiry(): void {
    if (!this.detail) { return; }
    this.modal.dismissAll();
    this.router.navigate(['/daily-query'], { queryParams: { name: this.detail.name || null, phone: this.detail.phone || null } });
  }

  /** Page of the bookings of this customer on screen (rows per page is chosen under the list). */
  epg = new ClientPage();
  pageSize = savedPageSize();

  rows: CustomerRow[] = [];
  total = 0;
  page = 1;
  search = '';
  loading = true;
  /** The list could not be loaded: say so, rather than "no customers". */
  loadFailed = false;

  /** The customer open in the dialog, or null when adding a new one. */
  detail: CustomerDetail | null = null;
  saving = false;

  /** What the customer agreed to, and when (DPDP): every change, newest first. */
  consents: ConsentRow[] = [];
  privacyBusy = false;
  private readonly privacy = inject(PrivacyService);

  readonly form = inject(FormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    phone: ['', [Validators.maxLength(40)]],
    email: ['', [Validators.maxLength(200), Validators.email]],
    company: ['', [Validators.maxLength(200)]],
    notes: ['', [Validators.maxLength(2000)]],
    messageOptIn: [false],
  });

  private readonly searchTyped$ = new Subject<string>();
  private readonly pageRequests$ = new Subject<number>();
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    // Only the newest request's answer is shown: switchMap drops an older search still on its way, which used to land last and
    // fill the list with the results for what was typed before.
    this.pageRequests$.pipe(
      switchMap(page => this.customers.list(this.search, page, this.pageSize).pipe(
        map(result => ({ page, result })),
        catchError(() => of(null)),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(answer => {
      this.loadFailed = !answer;
      if (answer) {
        this.rows = answer.result.items;
        this.total = answer.result.total;
        this.page = answer.page;
      }
      this.loading = false;
      this.cdr.markForCheck();
    });
    this.searchTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load(1));
    this.load(1);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  onSearchInput(value: string): void {
    this.search = value;
    this.searchTyped$.next(value.trim());
  }

  load(page: number): void {
    this.loading = true;
    this.loadFailed = false;
    this.pageRequests$.next(page);
  }

  /** A customer is being opened: a second click (or Enter) opened the drawer twice. */
  private opening = false;

  openCustomer(row: CustomerRow, dialog): void {
    if (this.opening) { return; }
    this.opening = true;
    this.customers.get(row.customerId).subscribe({ error: () => {
      this.opening = false;
      this.toast.error('Could not open the customer', 'Please try again.');
    }, next: detail => {
      this.opening = false;
      this.detail = detail; this.epg.reset();
      this.consents = [];
      this.privacy.consents(detail.customerId).subscribe({ next: c => { this.consents = c; this.cdr.markForCheck(); }, error: () => {} });
      this.form.reset({
        name: detail.name,
        phone: detail.phone ?? '',
        email: detail.email ?? '',
        company: detail.company ?? '',
        notes: detail.notes ?? '',
        messageOptIn: detail.messageOptIn,
      });
      // An anonymised customer is a record of what happened, not a person: nothing to edit.
      if (detail.anonymisedAt) this.form.disable(); else this.form.enable();
      this.modal.open(dialog, { size: 'drawer', watchInputs: true });
    } });
  }

  /** Where a consent change came from, in words. */
  sourceText(source: string): string {
    switch (source) {
      case 'staff': return 'Recorded by staff';
      case 'website': return 'Website enquiry form';
      case 'customer-page': return 'Customer page (by the customer)';
      case 'anonymised': return 'Details removed';
      case 'earlier': return 'Before consent records were kept';
      default: return source;
    }
  }

  /** Their right to a copy: everything held about them, as a JSON file to send them. */
  downloadData(): void {
    if (!this.detail || this.privacyBusy) return;
    const id = this.detail.customerId;
    this.privacyBusy = true;
    this.privacy.exportData(id).subscribe({
      next: blob => { this.privacyBusy = false; FileSaver.saveAs(blob, `customer-${id}-data.json`); this.cdr.markForCheck(); },
      error: () => { this.privacyBusy = false; Swal.fire({ icon: 'error', title: 'Could not download the data' }); this.cdr.markForCheck(); },
    });
  }

  /** Their right to erasure: everything but the tax records the law still needs goes, after a reason is given. */
  anonymise(): void {
    if (!this.detail || this.privacyBusy) return;
    const detail = this.detail;
    Swal.fire({
      titleText: `Remove ${detail.name}'s details?`,
      text: 'Their name, phone, email and notes, the guest details on their bookings, follow-up notes, and the copies of messages sent to them are removed for good. ' +
        'Invoices, credit notes and receipts keep what is printed on them for as long as tax law requires. This cannot be undone.',
      input: 'text',
      inputLabel: 'Why (for example: the customer asked, by email on 2 Dec)',
      // the API takes 300 characters; a longer reason came back as a technical error after the warning was accepted (review A16)
      inputAttributes: { maxlength: '300' },
      inputValidator: value => (!value?.trim() ? 'Say why.' : value.trim().length > 300 ? 'Keep it to 300 characters.' : null),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Remove their details',
      cancelButtonText: 'Keep them',
      customClass: { confirmButton: 'ui-swal-danger' },
    }).then(choice => {
      if (!choice.isConfirmed) return;
      this.privacyBusy = true;
      this.privacy.anonymise(detail.customerId, String(choice.value).trim()).subscribe({
        next: r => {
          this.privacyBusy = false;
          this.modal.dismissAll();
          this.toast.success('Details removed', r.taxRecordsKeptUntil
            ? `Tax records are kept until ${new Date(r.taxRecordsKeptUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}.`
            : 'Nothing about them is kept.');
          this.load(this.page);
        },
        error: e => {
          this.privacyBusy = false;
          Swal.fire({ icon: 'error', title: 'Not removed', text: apiErrorText(e, 'Please try again.') });
          this.cdr.markForCheck();
        },
      });
    });
  }

  openNew(dialog): void {
    this.detail = null;
    this.consents = [];
    this.form.enable();
    this.form.reset({ name: '', phone: '', email: '', company: '', notes: '', messageOptIn: false });
    this.modal.open(dialog, { size: 'drawer', watchInputs: true });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const body = { name: value.name!, phone: value.phone, email: value.email, company: value.company, notes: value.notes, messageOptIn: !!value.messageOptIn };
    this.saving = true;

    const request = this.detail ? this.customers.update(this.detail.customerId, body) : this.customers.create(body);
    (request as any).subscribe({
      next: () => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Saved', this.detail ? 'Customer updated.' : 'Customer added.');
        this.load(this.detail ? this.page : 1);
      },
      error: (error) => {
        this.saving = false;
        Swal.fire({
          icon: 'error',
          title: 'Could not save the customer',
          text: apiErrorText(error, 'Please check the details and try again.'),
        });
      },
    });
  }
}
