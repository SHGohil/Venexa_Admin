import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { Latest } from 'src/app/shared/utils/latest';
import { Router } from '@angular/router';
import { FunctionSheetsService, SheetListRow } from 'src/app/shared/services/function-sheets.service';

function iso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Confirmed events in a window of dates, each with the state of its function sheet. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-function-sheets',
  templateUrl: './function-sheets.component.html',
  styleUrls: ['./function-sheets.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FunctionSheetsComponent implements OnInit {
  private sheets = inject(FunctionSheetsService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  /** Page of the function sheets on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  private readonly today = iso(new Date());
  private readonly in60Days = iso(new Date(Date.now() + 60 * 864e5));
  from = this.today;
  to = this.in60Days;
  /** The dates, the group and the page stay in the address, for Back, a reload and a shared link (FS-02, 1 Jan 2027). */
  private readonly address = new ListAddress();
  /** Only the answer for the dates on screen is shown. */
  private readonly list = new Latest();
  rows: SheetListRow[] = [];
  /** The rows the chosen group shows; set on load and when the group changes, never rebuilt by a getter. */
  shown: SheetListRow[] = [];
  loading = true;
  failed = '';
  private group = 'all';

  /** Groups of the states the API sends. "Needs attention" is Not started or Needs reissue, as in the subtitle. */
  readonly filters = [
    { key: 'all', label: 'All' }, { key: 'attention', label: 'Needs attention' }, { key: 'Draft', label: 'Draft' }, { key: 'Issued', label: 'Issued' },
  ];

  ngOnInit(): void {
    this.from = this.address.day('from') || this.today;
    this.to = this.address.day('to') || this.in60Days;
    const group = this.address.text('show');
    this.group = this.filters.some(f => f.key === group) ? group : 'all';
    this.pg.page = this.address.page;
    this.load();
  }

  private remember(toTop = false): void {
    const usual = this.from === this.today && this.to === this.in60Days;
    this.address.remember({ from: usual ? null : this.from, to: usual ? null : this.to, show: this.group === 'all' ? null : this.group, page: this.pg.page }, toTop);
  }

  /**
   * What is wrong with the dates, said at the box. Nothing is asked then: the server's answer spoke of a year for dates two months
   * apart, with a Try again that could never work, and an emptied box quietly meant 60 days (FS-07, 1 Jan 2027).
   */
  get wrong(): { at: 'from' | 'to'; why: string } | null {
    if (!this.from) { return { at: 'from', why: 'Choose the first day.' }; }
    if (!this.to) { return { at: 'to', why: 'Choose the last day.' }; }
    if (this.to < this.from) { return { at: 'to', why: 'To cannot be before From.' }; }
    return Date.parse(this.to) - Date.parse(this.from) > 366 * 864e5 ? { at: 'to', why: 'Choose dates up to a year apart.' } : null;
  }

  changeDates(): void { this.pg.reset(); this.load(); }

  usualDates(): void { this.from = this.today; this.to = this.in60Days; this.changeDates(); }

  turn(page: number): void { this.pg.page = page; this.remember(true); }

  resize(size: number): void { this.pg.setSize(size); this.remember(); }

  load(): void {
    this.failed = '';
    if (this.wrong) {
      this.list.stop();
      this.rows = [];
      this.refilter();
      this.loading = false;
      return;
    }
    this.loading = true;
    this.remember();
    this.list.run(this.sheets.list(this.from, this.to), {
      next: rows => { this.rows = rows; this.refilter(); this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.refilter(); this.failed = pageError(e); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get show(): string { return this.group; }
  // Another group starts on its first page: page 3 of a long group showed an empty page 3 of a short one.
  set show(key: string) { this.group = key; this.pg.reset(); this.refilter(); this.remember(); }

  private matches(row: SheetListRow, key: string): boolean {
    if (key === 'all') { return true; }
    if (key === 'attention') { return row.state === 'Not started' || row.state === 'Needs reissue'; }
    return row.state === key;
  }

  private refilter(): void { this.shown = this.rows.filter(r => this.matches(r, this.group)); }

  count(key: string): number { return this.rows.filter(r => this.matches(r, key)).length; }

  get attention(): number {
    return this.rows.filter(r => r.state === 'Not started' || r.state === 'Needs reissue').length;
  }

  open(row: SheetListRow): void {
    this.router.navigate(['/function-sheets/event', row.eventsId]);
  }

  tagClass(state: string): string {
    const tone = state === 'Issued' ? 'ui-confirmed' : state === 'Needs reissue' ? 'ui-lost' : state === 'Draft' ? 'ui-tentative' : 'ui-neutral';
    return `ui-badge ${tone}`;
  }
}
