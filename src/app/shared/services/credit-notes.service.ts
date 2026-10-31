import { Injectable } from '@angular/core';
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
}

/** Credit notes: a document that takes an amount off an issued invoice. All the GST arithmetic is the API's. */
@Injectable({ providedIn: 'root' })
export class CreditNotesService {
  private readonly api = `${environment.backendAPIURL}/CreditNotes`;

  constructor(private http: HttpClient) {}

  // The dialog shows the API's own messages, so the global pop-up is skipped.
  private readonly own = { context: skipGlobalErrorDialog() };

  forInvoice(invoiceId: number): Observable<CreditNoteRow[]> { return this.http.get<CreditNoteRow[]>(this.api, { params: { invoiceId }, ...this.own }); }

  preview(invoiceId: number, lines: CreditLineWrite[]): Observable<CreditNotePreview> {
    return this.http.post<CreditNotePreview>(`${this.api}/preview`, { invoiceId, lines }, this.own);
  }

  issue(invoiceId: number, reason: string, lines: CreditLineWrite[]): Observable<{ note: CreditNoteRow }> {
    return this.http.post<{ note: CreditNoteRow }>(this.api, { invoiceId, reason, lines }, this.own);
  }
}
