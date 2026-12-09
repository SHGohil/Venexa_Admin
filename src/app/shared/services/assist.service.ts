import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface AssistStatus { enabled: boolean; ready: boolean; provider: string; model: string; }
export interface AssistFindRow { eventsId: number; guestName: string | null; eventDate: string | null; status: string; }
export interface AttentionRow { eventsId: number; guestName: string | null; status: string; eventDate: string | null; score: number; level: 'high' | 'medium'; reasons: string[]; }

export interface NextStep { action: string; type: string; inDays: number; }
export interface SummarySuggestion { suggestionId: number; summary: string; nextSteps: NextStep[]; risks: string[]; }
export interface ReplySuggestion { suggestionId: number; message: string; notes: string | null; }
export interface QuoteSuggestionLine { rateItemId: number; name: string; unit: string; unitPrice: number; gstRate: number; sacCode: string | null; quantity: number; note: string | null; }
export interface QuoteSuggestion { suggestionId: number; lines: QuoteSuggestionLine[]; reasoning: string | null; }

export interface AssistHistoryRow { suggestionId: number; kind: string; status: string; requestedByName: string | null; createdDate: string; decidedAt: string | null; answer: string; finalText: string | null; }

export interface AssistSettings {
  enabled: boolean;
  note: string | null;
  provider: string;
  model: string;
  ready: boolean;
  last30Days: number;
  inputTokens: number;
  outputTokens: number;
  usedPercent: number;
}

/** The sales assistant: suggestions a person edits and decides on, and the plain-rules list of enquiries that need attention. */
@Injectable({ providedIn: 'root' })
export class AssistService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Assist`;

  // The page shows the API's own messages (busy, switched off...), so the global pop-up is skipped.
  private readonly own = { context: skipGlobalErrorDialog() };

  status(): Observable<AssistStatus> { return this.http.get<AssistStatus>(`${this.api}/status`, this.own); }
  find(term: string): Observable<AssistFindRow[]> { return this.http.get<AssistFindRow[]>(`${this.api}/find`, { params: { term }, ...this.own }); }
  attention(): Observable<AttentionRow[]> { return this.http.get<AttentionRow[]>(`${this.api}/attention`, this.own); }

  summary(eventId: number): Observable<SummarySuggestion> { return this.http.post<SummarySuggestion>(`${this.api}/event/${eventId}/summary`, {}, this.own); }
  reply(eventId: number, tone: string | null, goal: string | null): Observable<ReplySuggestion> {
    return this.http.post<ReplySuggestion>(`${this.api}/event/${eventId}/reply`, { tone, goal }, this.own);
  }
  quote(eventId: number): Observable<QuoteSuggestion> { return this.http.post<QuoteSuggestion>(`${this.api}/event/${eventId}/quote`, {}, this.own); }

  decide(suggestionId: number, status: 'accepted' | 'edited' | 'dismissed', finalText: string | null): Observable<void> {
    return this.http.post<void>(`${this.api}/suggestions/${suggestionId}/decision`, { status, finalText }, this.own);
  }

  history(eventId: number): Observable<AssistHistoryRow[]> { return this.http.get<AssistHistoryRow[]>(`${this.api}/event/${eventId}/suggestions`, this.own); }

  settings(quiet = false): Observable<AssistSettings> { return this.http.get<AssistSettings>(`${environment.backendAPIURL}/Settings/assist`, quiet ? { context: skipGlobalErrorDialog() } : {}); }
  saveSettings(body: { enabled?: boolean; note?: string | null }): Observable<void> {
    return this.http.post<void>(`${environment.backendAPIURL}/Settings/assist`, body, this.own);
  }
}
