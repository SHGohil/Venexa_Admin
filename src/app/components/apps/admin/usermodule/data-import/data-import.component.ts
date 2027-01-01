import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import * as FileSaver from 'file-saver';
import { EMPTY, catchError, exhaustMap, timer } from 'rxjs';
import { ImportColumn, ImportKind, ImportProgress, ImportReport, ImportService, LastImport } from 'src/app/shared/services/import.service';
import { ToastService } from 'src/app/shared/services/toast.service';

/**
 * Bringing a venue's existing data in (backlog T33): choose what, download the template if needed, choose the Excel or CSV file,
 * check it (nothing is saved, every problem is listed by row and column), then import it once the check is clean.
 */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { pageError } from 'src/app/shared/utils/page-error';
import { newRequestId } from 'src/app/shared/utils/request-id';
/** A check's problems, then its notes, as CSV rows (Row, Column, Problem, Kind) for Excel (review, UI improvement 16). */
export function problemsCsv(r: Pick<ImportReport, 'errors' | 'warnings'>): string {
  const cell = (v: unknown) => { const t = String(v ?? ''); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = [['Row', 'Column', 'Problem', 'Kind'].join(',')];
  for (const e of r.errors) { lines.push([e.row, e.column ?? '', e.message, 'Problem'].map(cell).join(',')); }
  for (const w of r.warnings) { lines.push([w.row, w.column ?? '', w.message, 'Note'].map(cell).join(',')); }
  return lines.join('\r\n');
}

@Component({
  selector: 'app-data-import',
  templateUrl: './data-import.component.html',
  styleUrls: ['./data-import.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class DataImportComponent implements OnInit, OnDestroy {
  /** Page of the problems on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  /** Page of the notes: a file imported twice has as many as it has rows (IMP-13). */
  notesPg = new ClientPage();
  private api = inject(ImportService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  readonly kinds: { kind: ImportKind; label: string; hint: string }[] = [
    { kind: 'customers', label: 'Customers', hint: 'Names and contact details. The same phone number twice is one customer.' },
    { kind: 'rate-card', label: 'Rate card', hint: 'What you charge for, with prices before GST.' },
    { kind: 'bookings', label: 'Bookings', hint: 'Enquiries and bookings. Halls and time slots must already be in Master data.' },
  ];
  kind: ImportKind = 'customers';
  columns: Record<string, ImportColumn[]> = {};
  /** Why the list of columns could not be loaded, or ''. */
  columnsFailed = '';
  file: File | null = null;
  busy = false;
  report: ImportReport | null = null;
  error: string | null = null;
  /**
   * The check or import on its way. Choosing another file or kind while it ran let its answer land on the new choice, so a file
   * nobody had checked showed as clean and could be imported (review A6): a new choice drops it.
   */
  private readonly running = new Latest();
  /** What is being done, said on its button: an import also made the check's button read "Checking…". */
  saving = false;
  /** How far it is, asked every second while it runs (IMP-01, 1 Jan 2027: the page only said "Checking…"). */
  progress: ImportProgress | null = null;
  private readonly asking = new Latest();
  get progressText(): string {
    const p = this.progress;
    return p ? `${p.saving ? 'Saved' : 'Checked'} ${p.done.toLocaleString('en-IN')} of ${p.total.toLocaleString('en-IN')} rows` : '';
  }

  /** The last import of each kind, said under the choice so the same file is not brought in twice (review, UI improvement 16). */
  lastImports: LastImport[] = [];
  lastLoaded = false;
  get lastImport(): LastImport | null { return this.lastImports.find(l => l.kind === this.kind) ?? null; }

  ngOnDestroy(): void { this.stopAsking(); }

  ngOnInit(): void {
    this.loadLists();
  }

  /** What each file may hold, and what was brought in last. Failing was said by the general pop-up only (UI-19). */
  loadLists(): void {
    this.columnsFailed = '';
    this.api.columns().subscribe({
      next: c => { this.columns = c; this.cdr.markForCheck(); },
      error: e => { this.columnsFailed = pageError(e); this.cdr.markForCheck(); },
    });
    this.loadLast();
  }

  private loadLast(): void {
    this.api.last().subscribe({ next: l => { this.lastImports = l; this.lastLoaded = true; this.cdr.markForCheck(); }, error: () => {} });
  }

  /**
   * The check's problems and notes as a CSV to open in Excel beside the file (UI improvement 16): a long list was only on screen,
   * ten rows to a page, and had to be copied out by hand to fix.
   */
  downloadProblems(): void {
    const r = this.report;
    if (!r) { return; }
    const name = (this.file?.name ?? 'file').replace(/\.[^.]+$/, '');
    FileSaver.saveAs(new Blob(['\ufeff' + problemsCsv(r)], { type: 'text/csv;charset=utf-8' }), `${name}-problems.csv`);
  }

  choose(kind: ImportKind): void {
    this.kind = kind;
    this.reset();
  }

  get hint(): string {
    return this.kinds.find(k => k.kind === this.kind)?.hint ?? '';
  }

  /** The API's limits, said on the page: a larger file got a generic error and the row limit was never shown (review A4). */
  static readonly MaxBytes = 5 * 1024 * 1024;
  static readonly MaxRows = 5000;
  readonly limitsText = `Up to ${DataImportComponent.MaxRows.toLocaleString('en-IN')} rows and 5 MB in one file.`;

  onFile(input: HTMLInputElement): void {
    const chosen = input.files?.[0] ?? null;
    // Cleared once it is kept, so choosing the same file again (after fixing it, or after changing the tab) is noticed:
    // the browser sends no change for a file name it already has. Cancelling the picker keeps the file that was chosen.
    input.value = '';
    if (!chosen) { return; }
    this.stopRunning();
    this.report = null;
    if (chosen.size > DataImportComponent.MaxBytes) {
      this.file = null;
      this.error = `${chosen.name} is ${(chosen.size / 1024 / 1024).toFixed(1)} MB; a file can be at most 5 MB. Split it into smaller files.`;
      return;
    }
    this.file = chosen;
    this.error = null;
  }

  private stopRunning(): void {
    this.running.stop();
    this.stopAsking();
    this.busy = false;
  }

  private stopAsking(): void {
    this.asking.stop();
    this.progress = null;
  }

  private askProgress(run: string): void {
    this.progress = null;
    this.asking.run(timer(1000, 1000).pipe(exhaustMap(() => this.api.progress(run).pipe(catchError(() => EMPTY)))),
      { next: p => { if (p) { this.progress = p; this.cdr.markForCheck(); } } });
  }

  private reset(): void {
    this.stopRunning();
    this.file = null;
    this.report = null;
    this.error = null;
  }

  downloadTemplate(): void {
    this.api.template(this.kind).subscribe(blob => FileSaver.saveAs(blob, `tithibook-${this.kind}-template.csv`));
  }

  /** Check (nothing saved) or import (saved only when clean). */
  run(save: boolean): void {
    if (!this.file || this.busy) return;
    this.busy = true;
    this.saving = save;
    this.error = null;
    const file = this.file, kind = this.kind, run = newRequestId();
    this.askProgress(run);
    this.running.run(this.api.run(kind, file, save, run), {
      next: r => {
        if (file !== this.file || kind !== this.kind) return;
        this.busy = false;
        this.stopAsking();
        this.pg.reset();
        this.notesPg.reset();
        this.report = r;
        if (r.saved) { this.toast.success('Imported', `${r.created} added${r.skipped ? `, ${r.skipped} skipped` : ''}.`); this.loadLast(); }
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.stopAsking();
        this.error = e.status === 413
          ? 'The file is too large: a file can be at most 5 MB. Split it into smaller files.'
          : apiErrorText(e, 'The file could not be checked. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }

  /** The check found nothing wrong: the same file can be imported. */
  get canImport(): boolean {
    return !this.busy && !!this.report && !this.report.saved && this.report.errors.length === 0 && !!this.file;
  }
}
