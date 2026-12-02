import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** Someone a booking can be given to. */
export interface OwnerChoice { userId: number; userName: string; }

/**
 * Who owns a booking. "Own" access means the bookings someone owns; people holding events.assign can give a booking to someone
 * else (here, or on Daily Query) and hand a leaver's bookings over (Users screen).
 */
@Injectable({ providedIn: 'root' })
export class BookingOwnerService {
  private http = inject(HttpClient);

  /** Active people who can see bookings (needs events.assign). */
  owners() {
    return this.http.get<OwnerChoice[]>(`${environment.backendAPIURL}/Events/owners`);
  }

  /** Gives the booking to someone else; their open follow-ups on it move too. The caller shows any refusal. */
  changeOwner(eventId: number, ownerUserId: number) {
    return this.http.post(`${environment.backendAPIURL}/Events/${eventId}/owner`, { ownerUserId }, { context: skipGlobalErrorDialog() });
  }
}
