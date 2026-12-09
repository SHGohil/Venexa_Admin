import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** One change to a customer's consent: given or withdrawn, from where, under which notice version, by whom. */
export interface ConsentRow {
  channel: string;
  granted: boolean;
  source: 'staff' | 'website' | 'customer-page' | 'anonymised' | 'earlier' | string;
  noticeVersion: number | null;
  at: string;
  recordedBy: string | null;
}

export interface AnonymiseResult { done: boolean; refusal: string | null; taxRecordsKeptUntil: string | null; bookings: number; }

/** A customer, or a booking with no customer record, past its retention period. */
export interface RetentionDue { kind: 'customer' | 'booking'; id: number; name: string; bookings: number; booked: boolean; lastActivity: string; reason: string; }

export interface PrivacySettings {
  /** The venue's own text, or null while the default wording is used. */
  noticeText: string | null;
  /** What customers are shown now (the venue's text, or the default). */
  noticeShown: string;
  noticeVersion: number;
  noticeUpdatedAt: string | null;
  enquiryRetentionMonths: number;
  bookedRetentionYears: number;
}

/** India's data protection law (DPDP, backlog T30): consent history, a customer's copy of their data, anonymising, retention. */
@Injectable({ providedIn: 'root' })
export class PrivacyService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Privacy`;

  consents(customerId: number): Observable<ConsentRow[]> {
    return this.http.get<ConsentRow[]>(`${this.api}/customers/${customerId}/consents`);
  }

  /** Everything held about the customer, as a JSON file (their right to a copy). */
  exportData(customerId: number): Observable<Blob> {
    return this.http.get(`${this.api}/customers/${customerId}/export`, { responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  anonymise(customerId: number, reason: string): Observable<AnonymiseResult> {
    return this.http.post<AnonymiseResult>(`${this.api}/customers/${customerId}/anonymise`, { reason }, { context: skipGlobalErrorDialog() });
  }

  due(): Observable<RetentionDue[]> {
    return this.http.get<RetentionDue[]>(`${this.api}/due`);
  }

  anonymiseDue(customers: number[], bookings: number[]): Observable<{ anonymised: number; skipped: string[] }> {
    return this.http.post<{ anonymised: number; skipped: string[] }>(`${this.api}/anonymise`, { customers, bookings }, { context: skipGlobalErrorDialog() });
  }

  settings(quiet = false): Observable<PrivacySettings> {
    return this.http.get<PrivacySettings>(`${environment.backendAPIURL}/Settings/privacy`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  saveSettings(body: { noticeText: string | null; enquiryRetentionMonths: number; bookedRetentionYears: number }): Observable<void> {
    return this.http.post<void>(`${environment.backendAPIURL}/Settings/privacy`, body, { context: skipGlobalErrorDialog() });
  }

  /** The notice customers see (anonymous: the enquiry page and the customer page use it too). */
  notice(): Observable<{ business: string; text: string; version: number; updatedAt: string | null }> {
    return this.http.get<{ business: string; text: string; version: number; updatedAt: string | null }>(`${environment.backendAPIURL}/public/privacy`, { context: skipGlobalErrorDialog() });
  }

  /** The background jobs (T40): which are failing or have stopped, for people who read the access log. */
  jobs(): Observable<{ name: string; title: string; healthy: boolean; lastSucceeded: string | null; lastError: string | null }[]> {
    return this.http.get<{ name: string; title: string; healthy: boolean; lastSucceeded: string | null; lastError: string | null }[]>(`${environment.backendAPIURL}/Audit/jobs`, { context: skipGlobalErrorDialog() });
  }

  /** Security alerts (locked accounts, bursts of refused requests) in the last few days, for people who read the access log. */
  alerts(days = 7): Observable<{ count: number; since: string; latest: { at: string; actorName: string | null; action: string; details: string | null }[] }> {
    return this.http.get<{ count: number; since: string; latest: { at: string; actorName: string | null; action: string; details: string | null }[] }>(`${environment.backendAPIURL}/Audit/alerts`, { params: { days } });
  }
}
