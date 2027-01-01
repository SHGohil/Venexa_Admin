import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type FollowUpType = 'call' | 'whatsapp' | 'visit' | 'email' | 'other';
export type FollowUpView = 'today' | 'overdue' | 'upcoming' | 'done';

/** The kinds of contact, in the order they are offered. */
export const FOLLOW_UP_TYPES: { value: FollowUpType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'visit', label: 'Site visit' },
  { value: 'email', label: 'Email' },
  { value: 'other', label: 'Other' },
];

export function followUpTypeLabel(type: string): string {
  return FOLLOW_UP_TYPES.find(t => t.value === type)?.label ?? type;
}

export interface FollowUpRow {
  followUpId: number;
  eventsId: number;
  dueDate: string;
  type: FollowUpType;
  note: string | null;
  assignedTo: number | null;
  assignedToName: string | null;
  guestName: string | null;
  phonenumber: string | null;
  eventDate: string | null;
  eventStatusId: number | null;
  customerId: number | null;
  doneAt: string | null;
  doneNote: string | null;
  isOverdue: boolean;
}

export interface FollowUpSummary {
  dueToday: number;
  overdue: number;
  upcoming: number;
}

export interface FollowUpWrite {
  eventsId?: number;
  dueDate: string;
  type: FollowUpType;
  note?: string | null;
  assignedTo?: number | null;
}

export interface FollowUpDone {
  note?: string | null;
  nextDueDate?: string | null;
  nextType?: FollowUpType | null;
  nextNote?: string | null;
}

/** Follow-ups: planned contacts with customers about their enquiries. */
@Injectable({ providedIn: 'root' })
export class FollowUpsService {
  private http = inject(HttpClient);

  private readonly base = `${environment.backendAPIURL}/FollowUps`;

  /** One page of a list (today, overdue, upcoming or done) with the total from X-Total-Count. */
  list(view: FollowUpView, page: number, pageSize = 50): Observable<{ items: FollowUpRow[]; total: number }> {
    const params = new HttpParams().set('view', view).set('page', page).set('pageSize', pageSize);
    return this.http.get<FollowUpRow[]>(this.base, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }

  summary(): Observable<FollowUpSummary> {
    return this.http.get<FollowUpSummary>(`${this.base}/summary`);
  }

  forEvent(eventId: number): Observable<FollowUpRow[]> {
    return this.http.get<FollowUpRow[]>(`${this.base}/event/${eventId}`);
  }

  /** `quiet`: the page shows a refusal itself, so the global pop-up is skipped. */
  create(body: FollowUpWrite, quiet = false): Observable<{ followUpId: number }> {
    return this.http.post<{ followUpId: number }>(this.base, body, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  update(id: number, body: FollowUpWrite): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}`, body);
  }

  done(id: number, body: FollowUpDone): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/done`, body);
  }

  remove(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/delete`, {});
  }
}
