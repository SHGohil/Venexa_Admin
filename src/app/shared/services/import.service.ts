import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type ImportKind = 'customers' | 'rate-card' | 'bookings';

export interface ImportColumn { name: string; required: boolean; aliases: string[]; help: string; }

export interface ImportIssue { row: number; column: string | null; message: string; }

/** What an import did, or (on a check) would do. Nothing is saved while there is any error. */
export interface ImportReport {
  kind: ImportKind;
  saved: boolean;
  rows: number;
  created: number;
  skipped: number;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  columns: string[];
}

/** Bringing a venue's customers, rate card and bookings in from Excel or CSV (backlog T33). */
/** When a kind was last imported, by whom, and what it did ("12 created, 0 skipped from 12 rows"). */
export interface LastImport { kind: ImportKind; at: string; by: string | null; details: string | null; }

@Injectable({ providedIn: 'root' })
export class ImportService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Import`;

  /** The last import of each kind, from the audit log (review, UI improvement 16). */
  last(): Observable<LastImport[]> {
    return this.http.get<LastImport[]>(`${this.api}/last`, { context: skipGlobalErrorDialog() });
  }

  columns(): Observable<Record<ImportKind, ImportColumn[]>> {
    return this.http.get<Record<ImportKind, ImportColumn[]>>(`${this.api}/columns`);
  }

  template(kind: ImportKind): Observable<Blob> {
    return this.http.get(`${this.api}/${kind}/template`, { responseType: 'blob' });
  }

  /** Checks the file (save = false: nothing is saved) or imports it (save = true: only when the check is clean). */
  run(kind: ImportKind, file: File, save: boolean): Observable<ImportReport> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<ImportReport>(`${this.api}/${kind}`, form, { params: { save }, context: skipGlobalErrorDialog() });
  }
}
