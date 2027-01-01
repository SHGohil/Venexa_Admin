import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { OutstandingRow, PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';

/** Who still owes money and who is overdue, worst first, plus a way to open any event's ledger. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { ListAddress } from 'src/app/shared/utils/list-address';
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
  private readonly address = new ListAddress();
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
    this.show = (['Overdue', 'Part paid', 'Unpaid'] as const).find(s => s === this.address.text('tab')) ?? 'all';
    this.pg.page = this.address.page;
    this.term = this.address.text('q');
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(term => this.find(term));
    this.load();
    if (this.term) { this.answersOpen = true; this.find(this.term); }   // after Back: the next match can be opened (UI-08)
  }

  /** Which bookings are listed, and on which page; the search above them finds any booking. */
  setShow(show: PaymentsComponent['show']): void { this.show = show; this.pg.reset(); this.remember(); }
  setPage(page: number): void { this.pg.page = page; this.remember(); }
  setSize(size: number): void { this.pg.setSize(size); this.remember(); }
  private remember(): void { this.address.remember({ tab: this.show === 'all' ? null : this.show, q: this.term.trim(), page: this.pg.page }); }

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

  /** Whether the answers of the finder show. They lie over the list, and went away only when the text was removed (PAY-05). */
  answersOpen = false;

  /** A press anywhere else closes them; the text stays, and a click in the box shows them again. */
  @HostListener('document:pointerdown', ['$event.target'])
  closeAnswers(target: EventTarget | null): void {
    if (this.answersOpen && !(target instanceof Element && target.closest('.pay-find'))) { this.answersOpen = false; }
  }

  /** The same for the keyboard: Tab went on to something outside the finder. Not when the window itself lost the cursor. */
  leftFinder(event: FocusEvent): void {
    if (event.relatedTarget) { this.closeAnswers(event.relatedTarget); }
  }

  onTerm(term: string): void {
    this.term = term;
    this.answersOpen = true;
    this.typed$.next(term);
  }

  private find(term: string): void {
    this.remember();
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
