import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type MessageStatus = 'Pending' | 'Sent' | 'Failed' | 'Skipped';

export interface MessageRow {
  messageId: number;
  templateKey: string;
  toName: string | null;
  toPhone: string | null;
  body: string;
  status: MessageStatus;
  attempts: number;
  error: string | null;
  nextAttemptAt: string | null;
  sentAt: string | null;
  createdDate: string;
  eventsId: number | null;
  customerId: number | null;
}

export interface MessageSummary {
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
}

export interface MessageTemplate {
  messageTemplateId: number;
  key: string;
  name: string;
  audience: string;
  body: string;
  providerTemplateName: string | null;
  isEnabled: boolean;
  placeholders: string[];
}

export interface MessageSettings {
  messagesEnabled: boolean;
  ownerPhone: string | null;
  quietStartHour: number;
  quietEndHour: number;
  provider: string;
  functionSheetPhones: string | null;
}

/** The message outbox, the templates and the messaging switches. */
@Injectable({ providedIn: 'root' })
export class MessagesService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Messages`;

  outbox(status: string, page: number, pageSize = 50): Observable<{ items: MessageRow[]; total: number }> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) { params = params.set('status', status); }
    return this.http.get<MessageRow[]>(`${this.api}/outbox`, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }

  summary(): Observable<MessageSummary> {
    return this.http.get<MessageSummary>(`${this.api}/summary`);
  }

  retry(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/outbox/${id}/retry`, {});
  }

  templates(): Observable<MessageTemplate[]> {
    return this.http.get<MessageTemplate[]>(`${this.api}/templates`);
  }

  // The screens show the API's own message in a dialog, so the global pop-up is skipped for saves and the test.
  saveTemplate(id: number, body: { body: string; providerTemplateName: string | null; isEnabled: boolean }): Observable<void> {
    return this.http.post<void>(`${this.api}/templates/${id}`, body, { context: skipGlobalErrorDialog() });
  }

  /** Only on or off. The wording is not sent along: it would put back what a colleague has changed since the page was opened (MSG-01). */
  switchTemplate(id: number, isEnabled: boolean): Observable<void> {
    return this.http.post<void>(`${this.api}/templates/${id}`, { isEnabled }, { context: skipGlobalErrorDialog() });
  }

  settings(): Observable<MessageSettings> {
    return this.http.get<MessageSettings>(`${this.api}/settings`);
  }

  saveSettings(body: Partial<Omit<MessageSettings, 'provider'>>): Observable<void> {
    return this.http.post<void>(`${this.api}/settings`, body, { context: skipGlobalErrorDialog() });
  }

  test(phone: string, templateKey: string): Observable<MessageRow> {
    return this.http.post<MessageRow>(`${this.api}/test`, { phone, templateKey }, { context: skipGlobalErrorDialog() });
  }
}
