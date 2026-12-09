import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface FinalCountLine {
  quoteLineId: number;
  description: string;
  unit: string | null;
  /** Priced per plate, guest, pax, head or cover. */
  perGuest: boolean;
  /** The quoted quantity: the guarantee. */
  guaranteed: number;
  quotedRate: number;
  gstRate: number;
  served: number | null;
  extra: number | null;
  billedRate: number | null;
}

export interface RecordedCount {
  finalCountId: number;
  recordedAt: string;
  notes: string | null;
  extraInvoiceId: number | null;
  extraInvoiceNumber: string | null;
  extraInvoiceStatus: string | null;
  /** Per-guest units under the guarantee (billed at the guarantee all the same). */
  shortfall: number;
  extraUnits: number;
}

export interface FinalCountState {
  eventsId: number;
  eventDate: string | null;
  quoteId: number | null;
  quoteNumber: string | null;
  quoteInvoiceNumber: string | null;
  lines: FinalCountLine[];
  recorded: RecordedCount | null;
  /** Why a count cannot be recorded now; null when it can. */
  blocker: string | null;
}

export interface FinalCountDue {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  quoteNumber: string;
}

export interface FinalCountWrite {
  eventsId: number;
  lines: { quoteLineId: number; served: number; rate?: number | null }[];
  notes?: string | null;
  requestId: string;
}

/** The final count after an event: plates served against the accepted quote's guarantee, extra plates on their own invoice. */
@Injectable({ providedIn: 'root' })
export class FinalCountsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.backendAPIURL}/FinalCounts`;
  private readonly quiet = { context: skipGlobalErrorDialog() };

  forEvent(eventId: number): Observable<FinalCountState> {
    return this.http.get<FinalCountState>(`${this.base}/event/${eventId}`, this.quiet);
  }

  record(body: FinalCountWrite): Observable<FinalCountState> {
    return this.http.post<FinalCountState>(this.base, body, this.quiet);
  }

  due(): Observable<FinalCountDue[]> {
    return this.http.get<FinalCountDue[]>(`${this.base}/due`, this.quiet);
  }
}
