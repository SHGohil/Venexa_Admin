import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { OutstandingRow, PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';

/** Who still owes money and who is overdue, worst first, plus a way to open any event's ledger. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-payments',
  templateUrl: './payments.component.html',
  styleUrls: ['./payments.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentsComponent implements OnInit {
  private payments = inject(PaymentsService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the bookings with money due on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  rows: OutstandingRow[] = [];
  loading = true;
  private readonly search = new Latest();
  /** The list could not be loaded: said as such, never shown as "nothing is due". */
  failed = '';
  /** Display filter over the API's own payment status (no status is worked out here). */
  show: 'all' | 'Overdue' | 'Part paid' | 'Unpaid' = 'all';

  term = '';
  choices: { eventsId: number; guestName: string | null; phonenumber: string | null; eventDate: string | null }[] = [];
  searching = false;

  private readonly typed$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(term => this.find(term));
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.payments.outstanding().subscribe({
      next: rows => { this.rows = rows; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.loading = false; this.failed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  get shownRows(): OutstandingRow[] { return this.show === 'all' ? this.rows : this.rows.filter(r => r.status === this.show); }
  count(status: string): number { return this.rows.filter(r => r.status === status).length; }

  get totalBalance(): number {
    return this.rows.reduce((sum, r) => sum + r.balance, 0);
  }

  get totalOverdue(): number {
    return this.rows.reduce((sum, r) => sum + r.overdue, 0);
  }

  onTerm(term: string): void {
    this.term = term;
    this.typed$.next(term);
  }

  private find(term: string): void {
    if (term.trim().length < 2) { this.search.stop(); this.choices = []; this.searching = false; this.answeredFor = null; this.cdr.markForCheck(); return; }
    this.searching = true;
    this.searchFailed = '';
    const asked = term.trim();
    this.search.run(this.payments.eventSearch(asked), {   // the answer for what was typed last (review UI-9)
      next: choices => { this.choices = choices; this.searching = false; this.answeredFor = asked; this.cdr.markForCheck(); },
      error: e => { this.choices = []; this.searching = false; this.searchFailed = pageError(e); this.answeredFor = asked; this.cdr.markForCheck(); },
    });
  }

  /** What the last answer was for: "No booking matches" is said only for what is in the box now, not while typing. */
  answeredFor: string | null = null;
  searchFailed = '';
  get noMatch(): boolean { return !this.searching && !this.choices.length && this.answeredFor !== null && this.answeredFor === this.term.trim(); }

  open(eventId: number): void {
    this.router.navigate(['/payments/event', eventId]);
  }

  tagClass(status: string): string {
    return status === 'Overdue' ? 'pay-overdue' : status === 'Paid' ? 'pay-paid' : 'pay-part';
  }
}
