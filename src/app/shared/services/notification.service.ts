import { readAuthToken } from './auth-token';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Subject, tap } from 'rxjs';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { environment } from '../../../environments/environment';

@Injectable({
 providedIn: 'root'
})
export class NotificationService {
 /** Read per request - see auth-token.ts for why this is not cached. */
 get token(): string { return readAuthToken(); }

 /** Fires after anything was marked read, so the bell and the Notifications page stay in step. */
 private readonly changed = new Subject<void>();
 readonly changed$ = this.changed.asObservable();

 constructor(public http: HttpClient) { }

 getnotification() {
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${this.token}`
    });
    const url = environment.backendAPIURL + `/EventNotifications`;
    return this.http.get(url, { headers, responseType: 'json' });
 }

 /** R-48: what the bell needs (unread count and the newest few), instead of the whole week's list on every poll. */
 summary(take = 5) {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    return this.http.get<{ unread: number; items: any[] }>(environment.backendAPIURL + '/EventNotifications/summary', { headers, params: { take }, context: skipGlobalErrorDialog() });
 }

 /** The person has read this notice: the bell stops counting it for them (and only them). */
 markRead(id: number) {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    return this.http.post<void>(environment.backendAPIURL + `/EventNotifications/${id}/read`, {}, { headers, context: skipGlobalErrorDialog() }).pipe(tap(() => this.changed.next()));
 }

 /** Everything the person can see in the list is now read by them. */
 markAllRead() {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    return this.http.post<{ marked: number }>(environment.backendAPIURL + '/EventNotifications/read-all', {}, { headers, context: skipGlobalErrorDialog() }).pipe(tap(() => this.changed.next()));
 }

 getEventdetail(id) {
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  // const date = new Date().toISOString().split('.')[0];
  const url = environment.backendAPIURL+`/Events/${id}`
  // var url = environment.backendAPIURL+`/Events/0/status`
 
  return this.http.get(url, { headers, responseType: 'json' });
}
}
