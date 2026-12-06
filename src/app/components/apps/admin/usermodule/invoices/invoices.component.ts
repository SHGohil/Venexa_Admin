import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';

/** Tax invoices issued from accepted quotes. They are made from the Quotes screen and are never edited, only cancelled. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-invoices',
  templateUrl: './invoices.component.html',
  styleUrls: ['./invoices.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InvoicesComponent implements OnInit {
  pageSize = savedPageSize();
  readonly tabs = [
    { value: '', label: 'All' }, { value: 'Issued', label: 'Issued' }, { value: 'Cancelled', label: 'Cancelled' },
  ];

  status = '';
  search = '';
  rows: InvoiceRow[] = [];
  total = 0;
  page = 1;
  loading = true;

  private readonly searchTyped$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  constructor(private billing: BillingService, private router: Router, private cdr: ChangeDetectorRef, public perm: PermissionService) {}

  ngOnInit(): void {
    this.searchTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
    this.load(1);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  onSearch(term: string): void {
    this.search = term;
    this.searchTyped$.next(term);
  }

  setStatus(status: string): void {
    this.status = status;
    this.load(1);
  }

  load(page: number): void {
    this.loading = true;
    this.page = page;
    this.billing.invoices(this.status, this.search, page, this.pageSize).subscribe({
      next: ({ items, total }) => { this.rows = items; this.total = total; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.rows = []; this.total = 0; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  open(row: InvoiceRow): void {
    this.router.navigate(['/invoices', row.invoiceId]);
  }

  tagClass(status: string): string {
    return status === 'Cancelled' ? 'inv-cancelled' : 'inv-issued';
  }
}
