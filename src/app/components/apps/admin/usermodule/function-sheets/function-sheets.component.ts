import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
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
  from = iso(new Date());
  to = iso(new Date(Date.now() + 60 * 864e5));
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
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.sheets.list(this.from, this.to).subscribe({
      next: rows => { this.rows = rows; this.refilter(); this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.refilter(); this.failed = pageError(e); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get show(): string { return this.group; }
  // Another group starts on its first page: page 3 of a long group showed an empty page 3 of a short one.
  set show(key: string) { this.group = key; this.pg.reset(); this.refilter(); }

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
