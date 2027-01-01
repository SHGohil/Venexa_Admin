import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** One step of the policy: cancelling at least `daysBefore` days ahead keeps `chargePercent` of the booking's value. */
export interface CancellationBand { daysBefore: number; chargePercent: number; }

/** What cancelling would do (nothing is changed by asking). */
export interface CancellationPlan {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  eventStatusId: number;
  daysBefore: number | null;
  policy: CancellationBand[];
  policyPercent: number | null;
  chargePercent: number | null;
  valueBefore: number;
  chargeEstimate: number | null;
  received: number;
  refundEstimate: number | null;
  depositHeld: number;
  settledBy: string;
  alreadyCancelled: boolean;
  cannotCancel: string | null;
  /** What of the money received was paid online and can go back through the payment gateway switched on now. */
  onlineRefundable?: number;
}

/** The record of a cancelled booking. */
export interface BookingCancellation {
  bookingCancellationId: number;
  eventsId: number;
  cancelledAt: string;
  cancelledBy: number | null;
  reason: string;
  daysBefore: number | null;
  policyPercent: number | null;
  chargePercent: number;
  valueBefore: number;
  chargeAmount: number;
  receivedBefore: number;
  refundDue: number;
  refundPaymentId: number | null;
  /** Refunded since the cancellation (reversed refunds do not count), and what is still to go back (CAN-01, CAN-02). */
  refunded: number;
  refundLeft: number;
  documents: string | null;
  /** Only in the answer to cancel() with refundOnline: what went back through the gateway, and why the rest did not. */
  refundedOnline?: number;
  onlineRefundProblem?: string | null;
}

export interface CancellationRow {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  cancelledAt: string;
  cancelledBy: string | null;
  executive: string | null;
  reason: string;
  daysBefore: number | null;
  policyPercent: number | null;
  chargePercent: number;
  valueBefore: number;
  chargeAmount: number;
  receivedBefore: number;
  refundDue: number;
  refundRecorded: boolean;
  refunded: number;
  refundLeft: number;
  documents: string | null;
}

export interface CancellationReport { count: number; valueLost: number; chargesKept: number; refundsDue: number; refundsLeft: number; rows: CancellationRow[]; }

/**
 * Cancelling a held or confirmed booking (API: api/Cancellations). The API settles the money with ordinary documents (a credit
 * note, or a cancellation-charges quote), releases the halls and tidies everything attached; the screens only ask and show.
 */
@Injectable({ providedIn: 'root' })
export class CancellationsService {
  private http = inject(HttpClient);
  private api = `${environment.backendAPIURL}/Cancellations`;

  policy(quiet = false) {
    return this.http.get<CancellationBand[]>(`${this.api}/policy`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  savePolicy(bands: CancellationBand[]) {
    return this.http.post(`${this.api}/policy`, bands, { context: skipGlobalErrorDialog() });
  }

  preview(eventId: number, chargePercent: number | null = null) {
    let params = new HttpParams();
    if (chargePercent != null) params = params.set('chargePercent', String(chargePercent));
    return this.http.get<CancellationPlan>(`${this.api}/event/${eventId}/preview`, { params, context: skipGlobalErrorDialog() });
  }

  cancel(eventId: number, body: { reason: string; chargePercent: number | null; refundModeId: number | null; refundOnline?: boolean }) {
    return this.http.post<BookingCancellation>(`${this.api}/event/${eventId}`, body, { context: skipGlobalErrorDialog() });
  }

  /** The cancellation record of a booking; 404 (handled by the caller) when it was not cancelled. */
  record(eventId: number) {
    return this.http.get<BookingCancellation>(`${this.api}/event/${eventId}`, { context: skipGlobalErrorDialog() });
  }

  report(from: string, to: string) {
    return this.http.get<CancellationReport>(this.api, { params: { from, to }, context: skipGlobalErrorDialog() });
  }
}
