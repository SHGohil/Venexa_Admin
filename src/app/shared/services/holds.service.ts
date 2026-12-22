import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** Another tentative hold on the slot being looked at, or (`confirmed`) the confirmed booking that holds it (GAP-10). */
export interface HoldRow {
  eventsId: number;
  guestName: string | null;
  personName: string | null;
  eventDate: string | null;
  holdExpiresAt: string | null;
  /** A confirmed booking holds the slot: a hold there cannot be confirmed or extended. These rows come first. */
  confirmed?: boolean;
}

/** Tentative holds: who else holds a slot, and giving a hold more time. */
@Injectable({ providedIn: 'root' })
export class HoldsService {
  private http = inject(HttpClient);

  private readonly base = `${environment.backendAPIURL}/Events`;

  /**
   * Other active holds on the same venues and time slots, on any day from `date` to `endDate`. The lookup only warns; it never
   * blocks. The end day was never sent, so a booking over several days was checked against its first day only (review CON-11).
   */
  others(venueIds: (number | string)[], timeIds: (number | string)[], date: string, excludeId: number | null, endDate?: string | null): Observable<HoldRow[]> {
    let params = new HttpParams()
      .set('venueIds', venueIds.join(','))
      .set('eventTimeIds', timeIds.join(','))
      .set('date', date.slice(0, 10))
      .set('excludeId', excludeId ?? 0);
    if (endDate) {
      params = params.set('endDate', endDate.slice(0, 10));
    }
    return this.http.get<HoldRow[]>(`${this.base}/holds`, { params, context: skipGlobalErrorDialog() });
  }

  extend(eventId: number, days?: number): Observable<{ holdExpiresAt: string; rowVersion?: string | null }> {
    return this.http.post<{ holdExpiresAt: string }>(`${this.base}/${eventId}/hold/extend`, days ? { days } : {});
  }
}
