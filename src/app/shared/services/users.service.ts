import { readAuthToken } from './auth-token';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Who can take over someone's open work, and what it asks them to see ("bookings", "Follow-ups", "Day operations"). */
export interface HandoverChoices { people: { userId: number; userName: string }[]; sees: string[]; }

@Injectable({
  providedIn: 'root'
})
export class UsersService {
  http = inject(HttpClient);

  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  getUsers() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  
    const url = environment.backendAPIURL+`/Users`

    return this.http.get(url, { headers, responseType: 'json' });
  }
  getRoles() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  
    const url = environment.backendAPIURL+`/Roles`

    return this.http.get(url, { headers, responseType: 'json' });
  }
postusers(id , data) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  const url = id == 0 ? environment.backendAPIURL + `/Users` : environment.backendAPIURL + `/Users/${id}`;

    return this.http.post(url,data, { headers, responseType: 'json' });
  }
dleleteusers(id , data) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);

  
    const url = environment.backendAPIURL+`/Users/${id}/delete`


    return this.http.post(url,data, { headers, responseType: 'json' });
  }

  /** Switches an account off: no sign-in, sessions ended, history kept. Refused (409) while they own open bookings. */
  /** Switches two-step sign-in off for someone who lost their phone (users.manage; never your own). */
  twoFactorOff(id: number) {
    return this.http.post(`${environment.backendAPIURL}/Users/${id}/two-factor/off`, {});
  }

  deactivate(id: number) {
    return this.http.post(`${environment.backendAPIURL}/Users/${id}/deactivate`, {});
  }

  /** Switches an account back on (and lifts a lockout). */
  activate(id: number) {
    return this.http.post(`${environment.backendAPIURL}/Users/${id}/activate`, {});
  }

  /** Lifts the lock after too many wrong passwords. */
  unlock(id: number) {
    return this.http.post(`${environment.backendAPIURL}/Users/${id}/unlock`, {});
  }

  /** Who can take over everything this person still has open: the same rule as the hand-over itself. */
  handoverChoices(id: number) {
    return this.http.get<HandoverChoices>(`${environment.backendAPIURL}/Users/${id}/handover`);
  }

  /** Moves a person's open and upcoming bookings, open follow-ups, and open event tasks and run-of-show lines (GAP-09) to someone else. */
  handover(id: number, toUserId: number) {
    return this.http.post<{ bookings: number; followUps: number; tasks: number; runOfShowLines: number }>(`${environment.backendAPIURL}/Users/${id}/handover`, { toUserId });
  }
}
