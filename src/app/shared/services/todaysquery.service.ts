import { readAuthToken } from './auth-token';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { localDayStart } from '../utils/local-day';
@Injectable({
  providedIn: 'root'
})
export class TodaysqueryService {
  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  constructor(public http : HttpClient) 
  {  }

  getTodaysquerys() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    // Today by the local calendar (F6): toISOString() sent the UTC day and time, so from midnight to 05:30 in India the
    // API (which compares the date part only) answered with yesterday's events.
    const date = localDayStart();
    const url = environment.backendAPIURL+`/Reports?date=${encodeURIComponent(String(date))}`

    return this.http.get(url, { headers, responseType: 'json' });
 }

 getanalytics(year){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  const date = new Date().toISOString().split('.')[0];
  const url = environment.backendAPIURL+`/Analytics?year=${encodeURIComponent(String(year))}`

  return this.http.get(url, { headers, responseType: 'json' });
 }
}
