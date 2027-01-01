import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { Latest } from 'src/app/shared/utils/latest';
import { CancellationReport, CancellationRow, CancellationsService } from 'src/app/shared/services/cancellations.service';

/** Cancellations made in a period: what each booking was worth, what was kept, and what is to be (or was) refunded. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { isRefused, pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-cancellations',
  templateUrl: './cancellations.component.html',
  styleUrls: ['./cancellations.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CancellationsComponent implements OnInit {
  /** Page of the cancellations on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  private api = inject(CancellationsService);
  private cdr = inject(ChangeDetectorRef);

  /** The last 90 days, until other days are chosen. */
  private readonly usual = { from: CancellationsComponent.day(-90), to: CancellationsComponent.day(0) };
  from = this.usual.from;
  to = this.usual.to;
  /** The days and the page stay in the address, for Back, a reload and a shared link (MON-01, 1 Jan 2027). */
  private readonly address = new ListAddress();
  report: CancellationReport | null = null;
  loading = false;
  /** A day is missing: it must be chosen first. */
  error = '';
  /** Why the report could not be loaded, or '' (UI-19: the page offers to try again). */
  failed = '';
  /** The dates were refused: only other dates help, so there is no Try again. */
  refused = false;

  /** A calendar day `offset` days from today, as yyyy-MM-dd in local time. */
  static day(offset: number): string {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  ngOnInit(): void {
    this.from = this.address.day('from') || this.usual.from;
    this.to = this.address.day('to') || this.usual.to;
    this.pg.page = this.address.page;
    this.load();
  }

  private remember(toTop = false): void {
    if (!this.from || !this.to) { return; }
    const usual = this.from === this.usual.from && this.to === this.usual.to;
    this.address.remember({ from: usual ? null : this.from, to: usual ? null : this.to, page: this.pg.page }, toTop);
  }

  /** Other days start at the first page. */
  show(): void { this.pg.reset(); this.load(); }

  turn(page: number): void { this.pg.page = page; this.remember(true); }

  resize(size: number): void { this.pg.setSize(size); this.remember(); }

  /** Where the refund stands, from the refunds that still count (CAN-01, CAN-02). */
  refundWord(row: CancellationRow): string {
    if (row.refundLeft > 0) { return row.refunded > 0 ? 'Partly paid' : 'Still to pay'; }
    return row.refunded > 0 ? 'Recorded' : 'Nothing to pay';
  }

  private readonly latest = new Latest();

  load(): void {
    this.failed = '';
    this.error = '';
    if (!this.from || !this.to) {
      // It asked all the same, and showed the framework's "The value '' is invalid." (CAN-06, 1 Jan 2027). The report of the days
      // before, or one on its way, is not for these days either.
      this.error = 'Choose the first and last day.';
      this.latest.stop();
      this.loading = false;
      this.report = null;
      return;
    }
    this.loading = true;
    this.remember();
    // One answer at a time, and none kept from earlier dates under an error (review N-FE-54 to N-FE-62).
    this.latest.run(this.api.report(this.from, this.to), {
      next: r => { this.report = r; this.loading = false; this.cdr.markForCheck(); },
      error: e => {
        this.report = null;
        this.loading = false;
        this.failed = pageError(e);
        this.refused = isRefused(e);
        this.cdr.markForCheck();
      },
    });
  }
}
