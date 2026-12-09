import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** Another tentative hold on the slot being looked at. */
export interface HoldRow {
  eventsId: number;
  guestName: string | null;
  personName: string | null;
  eventDate: string | null;
  holdExpiresAt: string | null;
}

/** Tentative holds: who else holds a slot, and giving a hold more time. */
@Injectable({ providedIn: 'root' })
export class HoldsService {
  private http = inject(HttpClient);

  private readonly base = `${environment.backendAPIURL}/Events`;

  /** Other active holds on the same venues, time slots and day. The lookup only warns; it never blocks. */
  others(venueIds: (number | string)[], timeIds: (number | string)[], date: string, excludeId: number | null): Observable<HoldRow[]> {
    const params = new HttpParams()
      .set('venueIds', venueIds.join(','))
      .set('eventTimeIds', timeIds.join(','))
      .set('date', date.slice(0, 10))
      .set('excludeId', excludeId ?? 0);
    return this.http.get<HoldRow[]>(`${this.base}/holds`, { params, context: skipGlobalErrorDialog() });
  }

  extend(eventId: number, days?: number): Observable<{ holdExpiresAt: string }> {
    return this.http.post<{ holdExpiresAt: string }>(`${this.base}/${eventId}/hold/extend`, days ? { days } : {});
  }
}
