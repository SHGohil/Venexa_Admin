import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { PaymentKind, PaymentsPage, PaymentsService } from 'src/app/shared/services/payments.service';
import { CreditNotesPage, CreditNotesService } from 'src/app/shared/services/credit-notes.service';
import { Latest } from 'src/app/shared/utils/latest';
import { isRefused, pageError } from 'src/app/shared/utils/page-error';

/**
 * G-08: the money of a period across bookings, for a day's cash-up without opening each booking.
 * One page, two uses (the route's `data.mode`): **Money received** (payments, deposits and refunds; `payments.view`)
 * and **Credit notes** (`invoices.view`). Both are paged by the API and honour the Own scope there.
 */
@Component({
  selector: 'app-period-ledger',
  templateUrl: './period-ledger.component.html',
  styleUrls: ['./period-ledger.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PeriodLedgerComponent implements OnInit {
  private payments = inject(PaymentsService);
  private credits = inject(CreditNotesService);
  private cdr = inject(ChangeDetectorRef);
  readonly mode: 'payments' | 'credits' = inject(ActivatedRoute).snapshot.data['mode'] === 'credits' ? 'credits' : 'payments';

  from = PeriodLedgerComponent.day(-6);
  to = PeriodLedgerComponent.day(0);
  kind: PaymentKind | '' = '';
  page = 1;
  pageSize = savedPageSize();

  paid: PaymentsPage | null = null;
  credited: CreditNotesPage | null = null;
  loading = false;
  private readonly list = new Latest();
  /** The days must be corrected: one is missing, or the API refused them. */
  error: string | null = null;
  /** Why the list could not be loaded, or '' (UI-19: the page offers to try again). */
  failed = '';

  readonly kinds: { value: PaymentKind | ''; label: string }[] = [
    { value: '', label: 'Everything' },
    { value: 'Payment', label: 'Payments' },
    { value: 'Refund', label: 'Refunds' },
    { value: 'Deposit', label: 'Deposits taken' },
    { value: 'DepositRefund', label: 'Deposits returned' },
  ];

  static day(offset: number): string {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  get title(): string { return this.mode === 'credits' ? 'Credit notes' : 'Money received'; }
  get subtitle(): string {
    return this.mode === 'credits' ? 'Every credit note issued in a period, across bookings'
      : 'Every payment, deposit and refund recorded in a period, across bookings';
  }
  get total(): number { return (this.mode === 'credits' ? this.credited?.total : this.paid?.total) ?? 0; }
  get loaded(): boolean { return this.mode === 'credits' ? !!this.credited : !!this.paid; }

  kindWord(kind: PaymentKind): string {
    return { Payment: 'Payment', Refund: 'Refund', Deposit: 'Deposit taken', DepositRefund: 'Deposit returned' }[kind] ?? kind;
  }

  ngOnInit(): void { this.load(); }

  /** Quick periods: today, the last 7 days, this month. */
  quick(which: 'today' | 'week' | 'month'): void {
    const now = new Date();
    this.to = PeriodLedgerComponent.day(0);
    this.from = which === 'today' ? this.to : which === 'week' ? PeriodLedgerComponent.day(-6)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    this.show();
  }

  /** A new period or filter starts at the first page. */
  show(): void { this.page = 1; this.load(); }

  /** The Show button: a second click while the list is loading does nothing (the button is not disabled, see the template). */
  showClicked(): void { if (!this.loading) { this.show(); } }

  setPage(p: number): void { this.page = p; this.load(); }
  setSize(n: number): void { this.pageSize = n; this.page = 1; this.load(); }

  load(): void {
    this.failed = '';
    if (!this.from || !this.to) { this.error = 'Choose the first and last day.'; return; }
    this.loading = true;
    this.error = null;
    const fail = (e: unknown) => {
      this.loading = false;
      // the previous dates' figures stayed under the error, as if they were these days' (review N-FE-30 to N-FE-37)
      this.credited = null;
      this.paid = null;
      if (isRefused(e)) { this.error = pageError(e); } else { this.failed = pageError(e); }
      this.cdr.markForCheck();
    };
    // one list's answer at a time, whichever tab, dates or page asked for it last (review UI-9)
    if (this.mode === 'credits') {
      this.list.run(this.credits.period(this.from, this.to, this.page, this.pageSize), {
        next: r => { this.credited = r; this.loading = false; this.cdr.markForCheck(); }, error: fail,
      });
    } else {
      this.list.run(this.payments.period(this.from, this.to, this.kind, this.page, this.pageSize), {
        next: r => { this.paid = r; this.loading = false; this.cdr.markForCheck(); }, error: fail,
      });
    }
  }
}
