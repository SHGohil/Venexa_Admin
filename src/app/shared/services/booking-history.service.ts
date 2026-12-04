import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface BookingHistoryRow {
  eventHistoryId: number;
  eventsId: number;
  changeType: string;
  changedByName: string | null;
  changedDate: string;
}

/**
 * A booking's history (GET EventHistory/by-event/{id}, events.view; the API answers 404 both for "no history" and for a booking
 * the caller may not see, so 404 reads as an empty list), and the booking itself for the booking page. Read only; added in Phase 07,
 * no API change.
 */
@Injectable({ providedIn: 'root' })
export class BookingHistoryService {
  private readonly http = inject(HttpClient);

  /**
   * The booking itself (GET Events/{id}, as ReportsService.getEventdetails) but without the global error dialog: on the booking page
   * a 403 or 404 (someone limited to their own bookings opening another's) is said on the page, not in a pop-up as well.
   */
  booking(eventId: number): Observable<any> {
    return this.http.get(`${environment.backendAPIURL}/Events/${eventId}`, { context: skipGlobalErrorDialog() });
  }

  forEvent(eventId: number): Observable<BookingHistoryRow[]> {
    return this.http.get<BookingHistoryRow[]>(`${environment.backendAPIURL}/EventHistory/by-event/${eventId}`, { context: skipGlobalErrorDialog() })
      .pipe(catchError(e => e?.status === 404 ? of([]) : throwError(() => e)));
  }
}
