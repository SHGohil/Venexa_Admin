import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { CustomerDetail, CustomerRow, CustomersService } from 'src/app/shared/services/customers.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** The Customers screen: find a customer, see everything they have booked, correct their details. */
@Component({
  selector: 'app-customers',
  templateUrl: './customers.component.html',
  styleUrls: ['./customers.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CustomersComponent implements OnInit {
  readonly pageSize = 50;

  rows: CustomerRow[] = [];
  total = 0;
  page = 1;
  search = '';
  loading = true;

  /** The customer open in the dialog, or null when adding a new one. */
  detail: CustomerDetail | null = null;
  saving = false;

  readonly form = inject(FormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    phone: ['', [Validators.maxLength(40)]],
    email: ['', [Validators.maxLength(200), Validators.email]],
    company: ['', [Validators.maxLength(200)]],
    notes: ['', [Validators.maxLength(2000)]],
    messageOptIn: [false],
  });

  private readonly searchTyped$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private customers: CustomersService,
    private modal: ModalService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    public perm: PermissionService,
  ) {}

  ngOnInit(): void {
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
    this.customers.list(this.search, page, this.pageSize).subscribe({
      next: result => {
        this.rows = result.items;
        this.total = result.total;
        this.page = page;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  openCustomer(row: CustomerRow, dialog): void {
    this.customers.get(row.customerId).subscribe(detail => {
      this.detail = detail;
      this.form.reset({
        name: detail.name,
        phone: detail.phone ?? '',
        email: detail.email ?? '',
        company: detail.company ?? '',
        notes: detail.notes ?? '',
        messageOptIn: detail.messageOptIn,
      });
      this.modal.open(dialog, { size: 'lg' });
    });
  }

  openNew(dialog): void {
    this.detail = null;
    this.form.reset({ name: '', phone: '', email: '', company: '', notes: '', messageOptIn: false });
    this.modal.open(dialog, { size: 'lg' });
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
          text: typeof error?.error === 'string' ? error.error : 'Please check the details and try again.',
        });
      },
    });
  }
}
