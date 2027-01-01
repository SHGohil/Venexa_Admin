import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { BookingPhones, CustomerDetail, CustomerRow, CustomersService } from 'src/app/shared/services/customers.service';
import { ConsentRow, PrivacyService } from 'src/app/shared/services/privacy.service';
import * as FileSaver from 'file-saver';
import { ModalRef, ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { Router } from '@angular/router';

/** The Customers screen: find a customer, see everything they have booked, correct their details. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText, apiErrorTextAsync } from 'src/app/shared/utils/api-error';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { usableEmail, usablePhone } from 'src/app/shared/validators/contact-fields';
import { isWrong } from 'src/app/shared/validators/related-fields';

/** The digits of a phone number, to tell whether a save changed it (the API decides what the number really is). */
function digitsOf(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}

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
  async openBooking(eventsId: number): Promise<void> {
    if (!this.perm.has('events.view')) { return; }
    if (!(await this.modal.dismissAllAsking())) { return; }   // a note typed here was lost without a question (CUST-03)
    this.router.navigate(['/bookings', eventsId]);
  }

  /** New Enquiry with this customer's name and number filled in. */
  async newEnquiry(): Promise<void> {
    const customer = this.detail;
    if (!customer || !(await this.modal.dismissAllAsking())) { return; }
    this.router.navigate(['/daily-query'], { queryParams: { name: customer.name || null, phone: customer.phone || null } });
  }

  /** Page of the bookings of this customer on screen (rows per page is chosen under the list). */
  epg = new ClientPage();
  private readonly address = new ListAddress();
  pageSize = savedPageSize();

  rows: CustomerRow[] = [];
  total = 0;
  page = 1;
  search = '';
  loading = true;
  /** The list could not be loaded: say so, rather than "no customers". */
  loadFailed = '';

  /** The customer open in the dialog, or null when adding a new one. */
  detail: CustomerDetail | null = null;
  saving = false;

  /** What the customer agreed to, and when (DPDP): every change, newest first. */
  consents: ConsentRow[] = [];
  privacyBusy = false;
  private readonly privacy = inject(PrivacyService);

  /** The open dialog, so a save that keeps it open can mark it saved. */
  private dialogRef: ModalRef | null = null;

  /**
   * GAP-06: the customer's open and upcoming bookings that still carry another phone number (each booking keeps the number typed
   * when it was logged). Shown to `customers.manage` holders when the dialog opens and after the number is changed; null when none.
   */
  oldNumbers: BookingPhones | null = null;
  oldNumbersBusy = false;
  oldNumbersError = '';

  readonly form = inject(FormBuilder).group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],   // only spaces is no name
    phone: ['', [Validators.maxLength(40), usablePhone]],
    // One stored before it was checked does not stop the rest of the customer being corrected (GAP-16, as in the API).
    email: ['', [Validators.maxLength(200), (c: AbstractControl) => c.value && c.value === this.detail?.email ? null : usableEmail(c)]],
    company: ['', [Validators.maxLength(200)]],
    notes: ['', [Validators.maxLength(2000)]],
    messageOptIn: [false],
  });
  /** The field is red: its message shows exactly then. */
  readonly wrong = isWrong;

  private readonly searchTyped$ = new Subject<string>();
  private readonly pageRequests$ = new Subject<number>();
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.search = this.address.text('q');
    // Only the newest request's answer is shown: switchMap drops an older search still on its way, which used to land last and
    // fill the list with the results for what was typed before.
    this.pageRequests$.pipe(
      switchMap(page => this.customers.list(this.search, page, this.pageSize).pipe(catchError(e => of(pageError(e))))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(answer => {
      const last = typeof answer === 'string' ? this.page : Math.max(1, Math.ceil(answer.total / this.pageSize));
      if (this.page > last) { this.load(last); return; }   // the address names a page that is no longer there
      this.loadFailed = typeof answer === 'string' ? answer : '';
      if (typeof answer !== 'string') {
        this.rows = answer.items;
        this.total = answer.total;
      }
      this.loading = false;
      this.cdr.markForCheck();
    });
    this.searchTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load(1));
    this.load(this.address.page);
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
    this.loadFailed = '';
    this.page = page;
    this.address.remember({ q: this.search.trim(), page });
    this.pageRequests$.next(page);
  }

  /** A customer is being opened: a second click (or Enter) opened the drawer twice. */
  private opening = false;

  openCustomer(row: CustomerRow, dialog): void {
    if (this.opening) { return; }
    this.opening = true;
    this.customers.get(row.customerId).subscribe({ error: e => {
      this.opening = false;
      this.toast.error('Could not open the customer', pageError(e));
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
      this.clearOldNumbers();
      if (!detail.anonymisedAt) this.loadOldNumbers(detail.customerId);
      this.dialogRef = this.modal.open(dialog, { size: 'drawer', watchInputs: true });
    } });
  }

  /** The bookings of this customer still carrying another number; nothing is shown when the call fails or the role cannot change customers. */
  private loadOldNumbers(customerId: number, then?: (found: BookingPhones | null) => void): void {
    if (!this.perm.has('customers.manage')) { then?.(null); return; }
    this.customers.bookingPhones(customerId).subscribe({
      next: found => {
        if (this.detail?.customerId !== customerId) return;   // another customer was opened meanwhile
        this.oldNumbers = found.bookings.length ? found : null;
        this.cdr.markForCheck();
        then?.(this.oldNumbers);
      },
      error: () => then?.(null),
    });
  }

  private clearOldNumbers(): void {
    this.oldNumbers = null;
    this.oldNumbersBusy = false;
    this.oldNumbersError = '';
  }

  /** "Update N bookings": copies the customer's number onto every booking listed. */
  updateOldNumbers(): void {
    const detail = this.detail;
    const found = this.oldNumbers;
    if (!detail || !found?.canUpdate || this.oldNumbersBusy) return;
    this.oldNumbersBusy = true;
    this.oldNumbersError = '';
    this.customers.updateBookingPhones(detail.customerId, found.bookings.map(b => b.eventsId)).subscribe({
      next: result => {
        this.oldNumbersBusy = false;
        this.oldNumbers = null;
        const n = result.updated;
        this.toast.success('Bookings updated', `${n} booking${n === 1 ? ' now has' : 's now have'} ${found.customerPhone}.`);
        // anything still listed (a booking added or changed meanwhile) shows again
        this.loadOldNumbers(detail.customerId);
        this.cdr.markForCheck();
      },
      error: e => {
        this.oldNumbersBusy = false;
        this.oldNumbersError = apiErrorText(e, 'The bookings were not updated. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }

  /** "Leave them": hides the list until the customer is opened again. */
  leaveOldNumbers(): void {
    this.clearOldNumbers();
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
      error: async e => {
        this.privacyBusy = false;
        this.cdr.markForCheck();
        Swal.fire({ icon: 'error', title: 'Could not download the data', text: await apiErrorTextAsync(e, 'Please try again.') });
      },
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
    this.clearOldNumbers();
    this.form.enable();
    this.form.reset({ name: '', phone: '', email: '', company: '', notes: '', messageOptIn: false });
    this.dialogRef = this.modal.open(dialog, { size: 'drawer', watchInputs: true });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      goToFirstMistake();
      return;
    }

    const value = this.form.getRawValue();
    const body = { name: value.name!, phone: value.phone, email: value.email, company: value.company, notes: value.notes, messageOptIn: !!value.messageOptIn };
    this.saving = true;

    const editing = this.detail;
    const phoneChanged = !!editing && digitsOf(value.phone) !== digitsOf(editing.phone);
    const request = editing ? this.customers.update(editing.customerId, body) : this.customers.create(body);
    (request as any).subscribe({
      next: () => {
        if (!editing || !phoneChanged) {
          this.saving = false;
          this.modal.dismissAll();
          this.toast.success('Saved', editing ? 'Customer updated.' : 'Customer added.');
          this.load(editing ? this.page : 1);
          return;
        }
        // GAP-06: a new number does not reach the bookings already logged with the old one. When some are open or upcoming,
        // the dialog stays open and lists them with "Update N bookings"; otherwise it closes as before.
        this.loadOldNumbers(editing.customerId, found => {
          this.saving = false;
          this.load(this.page);
          if (!found) {
            this.modal.dismissAll();
            this.toast.success('Saved', 'Customer updated.');
            return;
          }
          editing.name = body.name.trim();
          editing.phone = found.customerPhone;
          this.form.markAsPristine();
          this.dialogRef?.markSaved();
          const n = found.bookings.length;
          this.toast.info('Saved', `${n} booking${n === 1 ? ' still has' : 's still have'} the old number.`);
          this.cdr.markForCheck();
        });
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
