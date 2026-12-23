import { readAuthToken } from './auth-token';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Observable } from 'rxjs';

/** Sent back (202) when an edit was filed for approval instead of applied. */
export interface EditOutcome { pendingApproval: boolean; message: string; }

/** What saving this booking will do for the signed-in person (GET Events/{id}/edit-rule). */
export interface EditRule {
  canEdit: boolean;
  needsApproval: boolean;
  hasPendingRequest: boolean;
  pendingRequestBy: string | null;
  pendingSince: string | null;
  message: string;
}

@Injectable({
  providedIn: 'root'
})
export class CalenderService {
  http = inject(HttpClient);

  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); } 
  /** Saves an edit. The answer is empty (204) when it applied, or `{ pendingApproval: true, message }` (202) when it waits for approval. */
  updateEvent(payload): Observable<EditOutcome | null> {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const url = environment.backendAPIURL + `/Events/${payload.eventsId}`;
    return this.http.post<EditOutcome | null>(url, payload, { headers, responseType: 'json', context: skipGlobalErrorDialog() });
  }

  /** What this person's save of this booking will do (the API's one approval rule), so the dialog can say it before the save. */
  editRule(eventId: number): Observable<EditRule> {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    return this.http.get<EditRule>(environment.backendAPIURL + `/Events/${eventId}/edit-rule`, { headers, context: skipGlobalErrorDialog() });
  }
  calenderdates(id) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
   
    const url = environment.backendAPIURL+`/Calenderview/${id}`

    return this.http.get(url, { headers, responseType: 'json' });
 } 
 onecalenderdates(id,month) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
   
    const url = environment.backendAPIURL+`/Calenderview/${id}/${month}`

    return this.http.get(url, { headers, responseType: 'json' });
 } 
  specialdates() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/SpecialDates`

    return this.http.get(url, { headers, responseType: 'json' });
 }


 currentdateevents(date){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const url = environment.backendAPIURL+`/Eventdetailsforcalender/0?date=${encodeURIComponent(String(date))}`

    // no pop-up when it fails: the calendar says so in the day's own panel
    return this.http.get(url, { headers, responseType: 'json', context: skipGlobalErrorDialog() });
 } 

 /** Every hall's slots on one day: booked, held or free (the calendar's day panel). */
 daySlots(day: string): Observable<DaySlots> {
    return this.http.get<DaySlots>(`${environment.backendAPIURL}/Calenderview/day-slots`, { params: { date: day }, context: skipGlobalErrorDialog() });
 }
}

export type DaySlotState = 'booked' | 'held' | 'free';
export interface DaySlots {
  date: string;
  slots: { eventTimeId: number; eventTimeName: string | null }[];
  halls: { venueId: number; venueName: string | null; states: DaySlotState[] }[];
}
