import { readAuthToken } from './auth-token';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ReportsService {
  http = inject(HttpClient);

  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  /**
   * Events with the given status (0 = Open). `when` limits them to upcoming or past events and
   * `from`/`to` (yyyy-mm-dd) to a date range, so the report asks for what it shows instead of
   * downloading every event and filtering in the browser.
   */
  getDailyquery(id, filters: { when?: 'upcoming' | 'past'; from?: string; to?: string } = {}) {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    let params = new HttpParams().set('exact', 'true');
    if (filters.when) { params = params.set('when', filters.when); }
    if (filters.from) { params = params.set('from', filters.from); }
    if (filters.to) { params = params.set('to', filters.to); }
    const url = environment.backendAPIURL + `/Events/${id}/status`;

    return this.http.get(url, { headers, params, responseType: 'json' });
 }
  /**
   * One page of the events with a status (0 = every status), newest first. The API keeps the
   * body a plain array and puts the total in the X-Total-Count header, so the total is returned
   * alongside the rows.
   */
  getEventsPage(statusId: number, page: number, pageSize = 50, filter: EventsFilter = {}) {
    const url = environment.backendAPIURL + `/Events/${encodeURIComponent(String(statusId))}/status`;
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    for (const [key, value] of Object.entries(filter)) {
      if (value !== null && value !== undefined && value !== '') { params = params.set(key, String(value)); }
    }

    return this.http.get<any[]>(url, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? res.body?.length ?? 0) }))
    );
  }

  getEventdetails(id) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/Events/${id}`
    // var url = environment.backendAPIURL+`/Events/0/status`

    return this.http.get(url, { headers, responseType: 'json' });
 }
  getEventStatus() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventStatus`
    // var url = environment.backendAPIURL+`/Events/0/status`

    return this.http.get(url, { headers, responseType: 'json' });
 }

 /**
  * Changes a password.
  *
  * The credentials go in the body, not the query string: a URL is recorded by IIS,
  * by any proxy, and in browser history. The API requires the current password
  * unless the caller is an Admin.
  */
 reset(userId:any, currentPassword:string, newPassword:string){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  const url = environment.backendAPIURL+`/resetpassword`

  return this.http.post(url, { userId, currentPassword, newPassword }, { headers, responseType: 'json', context: skipGlobalErrorDialog() });
 }

 eventstartandendtime(id:any){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);

  const url = environment.backendAPIURL+`/Available?eventid=${encodeURIComponent(String(id))}`

  return this.http.post(url, null,{ headers, responseType: 'json' });
 }
 eventstartandendtimebydate(id:any,date:any){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);

  const url = environment.backendAPIURL+`/Available/available/${encodeURIComponent(String(id))}?date=${encodeURIComponent(String(date))}`

  return this.http.post(url, null,{ headers, responseType: 'json' });
 }

}

/** Narrowing for GET Events/{status}/status (see EventsController.GetEventBystatus). */
export interface EventsFilter {
  when?: 'upcoming' | 'past';
  order?: 'soonest' | 'newest';
  search?: string;
  venueId?: number | null;
  from?: string;
  to?: string;
}
