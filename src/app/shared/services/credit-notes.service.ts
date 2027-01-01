import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface CreditNoteRow {
  creditNoteId: number;
  eventsId: number;
  invoiceId: number;
  invoiceNumber: string;
  number: string;
  creditDate: string;
  reason: string;
  total: number;
  eInvoiceStatus?: 'NotNeeded' | 'Pending' | 'Registered';
  irn?: string | null;
  irnAckNumber?: string | null;
  irnAckDate?: string | null;
}

export interface CreditLineWrite {
  description: string;
  sacCode?: string | null;
  unit?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
}

export interface CreditNotePreview {
  intraState: boolean;
  totals: { subtotal: number; cgst: number; sgst: number; igst: number; roundOff: number; total: number };
  remaining: number;
  fits: boolean;
  /** Why the lines do not fit the invoice's GST rates (a rate it does not have, or more than it charged at one); null when they do. */
  problem?: string | null;
}

/** Credit notes: a document that takes an amount off an issued invoice. All the GST arithmetic is the API's. */
export interface CreditNotePeriodRow {
  creditNoteId: number; eventsId: number; guestName: string | null; invoiceId: number; invoiceNumber: string; number: string;
  creditDate: string; reason: string; total: number;
}
export interface CreditNotesPage { items: CreditNotePeriodRow[]; total: number; credited: number; }

@Injectable({ providedIn: 'root' })
export class CreditNotesService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/CreditNotes`;

  // The dialog shows the API's own messages, so the global pop-up is skipped.
  private readonly own = { context: skipGlobalErrorDialog() };

  /** G-08: the credit notes dated in a period across bookings, one page, with the period's total. */
  period(from: string, to: string, page: number, pageSize: number): Observable<CreditNotesPage> {
    return this.http.get<CreditNotesPage>(`${this.api}/period`, { params: { from, to, page, pageSize }, ...this.own });
  }

  forInvoice(invoiceId: number): Observable<CreditNoteRow[]> { return this.http.get<CreditNoteRow[]>(this.api, { params: { invoiceId }, ...this.own }); }

  /** How much of each invoice line, in its order, can still be credited (CN-02). */
  left(invoiceId: number): Observable<number[]> { return this.http.get<number[]>(`${this.api}/left`, { params: { invoiceId }, ...this.own }); }

  preview(invoiceId: number, lines: CreditLineWrite[]): Observable<CreditNotePreview> {
    return this.http.post<CreditNotePreview>(`${this.api}/preview`, { invoiceId, lines }, this.own);
  }

  /** The same requestId on a retry returns the credit note already issued (200) instead of issuing another. */
  issue(invoiceId: number, reason: string, lines: CreditLineWrite[], requestId?: string): Observable<{ note: CreditNoteRow }> {
    return this.http.post<{ note: CreditNoteRow }>(this.api, { invoiceId, reason, lines, requestId }, this.own);
  }
}
