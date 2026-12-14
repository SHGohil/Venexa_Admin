import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuditRow {
  auditEntryId: number;
  at: string;
  actorUserId: number | null;
  actorName: string | null;
  action: string;
  target: string | null;
  details: string | null;
}

/** The access log: who changed which role, permission or user. */
@Injectable({ providedIn: 'root' })
export class AuditService {
  private http = inject(HttpClient);


  /** `who`, `from` and `to` narrow the log to one person and to Indian calendar days, both included (review, UI improvement 17). */
  page(page: number, pageSize: number, action: string, filter: { who?: number | null; from?: string; to?: string } = {}): Observable<{ items: AuditRow[]; total: number }> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (action) {
      params = params.set('action', action);
    }
    if (filter.who) { params = params.set('actorUserId', filter.who); }
    if (filter.from) { params = params.set('from', filter.from); }
    if (filter.to) { params = params.set('to', filter.to); }
    return this.http.get<AuditRow[]>(`${environment.backendAPIURL}/Audit`, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }
}
