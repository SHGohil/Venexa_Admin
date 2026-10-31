import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FunctionSheetsService, SheetListRow } from 'src/app/shared/services/function-sheets.service';

function iso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Confirmed events in a window of dates, each with the state of its function sheet. */
@Component({
  selector: 'app-function-sheets',
  templateUrl: './function-sheets.component.html',
  styleUrls: ['./function-sheets.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FunctionSheetsComponent implements OnInit {
  from = iso(new Date());
  to = iso(new Date(Date.now() + 60 * 864e5));
  rows: SheetListRow[] = [];
  loading = true;

  constructor(private sheets: FunctionSheetsService, private router: Router, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.sheets.list(this.from, this.to).subscribe({
      next: rows => { this.rows = rows; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.rows = []; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get attention(): number {
    return this.rows.filter(r => r.state === 'Not started' || r.state === 'Needs reissue').length;
  }

  open(row: SheetListRow): void {
    this.router.navigate(['/admin/function-sheets/event', row.eventsId]);
  }

  tagClass(state: string): string {
    return state === 'Issued' ? 'fs-good' : state === 'Needs reissue' ? 'fs-bad' : state === 'Draft' ? 'fs-mid' : 'fs-off';
  }
}
