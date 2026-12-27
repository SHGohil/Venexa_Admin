import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { FinalCountDue, FinalCountsService } from 'src/app/shared/services/final-counts.service';

/** Tax invoices issued from accepted quotes. They are made from the Quotes screen and are never edited, only cancelled. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-invoices',
  templateUrl: './invoices.component.html',
  styleUrls: ['./invoices.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InvoicesComponent implements OnInit {
  private billing = inject(BillingService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  private readonly address = new ListAddress();
  pageSize = savedPageSize();
  readonly tabs = [
    { value: '', label: 'All' }, { value: 'Issued', label: 'Issued' }, { value: 'Cancelled', label: 'Cancelled' },
    { value: 'IrnPending', label: 'IRN pending' },
  ];

  status = '';
  search = '';
  rows: InvoiceRow[] = [];
  total = 0;
  page = 1;
  loading = true;
  /** The list could not be loaded: say so, rather than "no invoices". */
  loadFailed = '';
  /** Bookings held in the last 60 days, invoiced, with plates on the quote and no final count yet. */
  countsDue: FinalCountDue[] = [];

  private readonly searchTyped$ = new Subject<string>();
  private readonly pageRequests$ = new Subject<number>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly finalCounts = inject(FinalCountsService);

  ngOnInit(): void {
    this.status = this.tabs.find(t => t.value === this.address.text('tab'))?.value ?? '';
    this.search = this.address.text('q');
    // A reminder only: if it cannot be loaded, the list of invoices is shown all the same.
    this.finalCounts.due().pipe(catchError(() => of([] as FinalCountDue[])), takeUntilDestroyed(this.destroyRef))
      .subscribe(rows => { this.countsDue = rows; this.cdr.markForCheck(); });

    // Only the newest request's answer is shown: switchMap drops an older search or tab still on its way.
    this.pageRequests$.pipe(
      switchMap(page => this.billing.invoices(this.status, this.search, page, this.pageSize).pipe(catchError(e => of(pageError(e))))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(answer => {
      const page = typeof answer === 'string' ? null : answer;
      const last = Math.max(1, Math.ceil((page?.total ?? 0) / this.pageSize));
      if (page && this.page > last) { this.load(last); return; }   // the address names a page that is no longer there
      this.loadFailed = typeof answer === 'string' ? answer : '';
      this.rows = page?.items ?? [];
      this.total = page?.total ?? 0;
      this.loading = false;
      this.cdr.markForCheck();
    });
    this.searchTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
    this.load(this.address.page);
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
    this.loadFailed = '';
    this.page = page;
    this.address.remember({ tab: this.status, q: this.search.trim(), page });
    this.pageRequests$.next(page);
  }

  open(row: InvoiceRow): void {
    this.router.navigate(['/invoices', row.invoiceId]);
  }

  tagClass(status: string): string {
    return status === 'Cancelled' ? 'inv-cancelled' : 'inv-issued';
  }
}
