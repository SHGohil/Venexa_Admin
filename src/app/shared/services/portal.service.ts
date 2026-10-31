import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { SheetBooking, SheetContent } from './function-sheets.service';

// ---- what the customer sees --------------------------------------------------------------------

export interface PortalLine { description: string; quantity: number; unit: string | null; unitPrice: number; gstRate: number; amount: number; }

export interface PortalQuote {
  quoteId: number;
  number: string;
  version: number;
  status: string;
  validUntil: string;
  lines: PortalLine[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  terms: string | null;
  notes: string | null;
  canAccept: boolean;
  acceptedAt: string | null;
  acceptedName: string | null;
}

export interface PortalView {
  business: string;
  phone: string | null;
  email: string | null;
  event: { guestName: string | null; eventDate: string | null; eventEndDate: string | null; venues: string[]; slots: string[]; guestCount: number | null; status: string | null; eventType: string | null };
  quote: PortalQuote | null;
  invoices: { invoiceId: number; number: string; invoiceDate: string; dueDate: string | null; total: number }[];
  money: {
    billed: number; received: number; balance: number; overdue: number; status: string;
    plan: { label: string; amount: number; dueDate: string; state: string }[];
    payments: { paymentId: number; receivedOn: string; kind: string; amount: number; mode: string; receiptNumber: string | null }[];
  };
  functionSheet: { version: number; issuedAt: string; content: SheetContent; booking: SheetBooking } | null;
  canPay: boolean;
  gateway: string;
  suggestedAmount: number;
  advancePercent: number;
  linkExpiresAt: string;
  agreement: PortalAgreement | null;
  creditNotes: { creditNoteId: number; number: string; creditDate: string; invoiceNumber: string; total: number }[];
}

export interface PortalAgreement {
  agreementId: number;
  version: number;
  title: string;
  body: string;
  status: 'Sent' | 'Signed';
  sentAt: string | null;
  signedAt: string | null;
  signedName: string | null;
  fingerprint: string | null;
}

export interface PortalOrder {
  attemptId: number;
  gateway: string;
  orderId: string;
  keyId: string | null;
  amountPaise: number;
  currency: string;
  business: string;
  customerName: string | null;
  customerPhone: string | null;
}

// ---- what staff manage ----------------------------------------------------------------------------

export interface PortalLinkRow {
  portalLinkId: number;
  createdDate: string;
  createdByName: string | null;
  expiresAt: string;
  revokedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  active: boolean;
}

export interface PortalSettings { enabled: boolean; advancePercent: number; gateway: string; onlinePaymentReady: boolean; }

/** The customer portal: the customer's own page (reached only by its private link) and the staff screens that manage links. */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly api = environment.backendAPIURL;

  constructor(private http: HttpClient) {}

  // The portal page shows the API's own message, so the global pop-up is skipped.
  view(token: string): Observable<PortalView> {
    return this.http.get<PortalView>(`${this.api}/portal/${token}`, { context: skipGlobalErrorDialog() });
  }

  accept(token: string, quoteId: number, name: string): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/quote/accept`, { quoteId, name, agree: true }, { context: skipGlobalErrorDialog() });
  }

  sign(token: string, agreementId: number, name: string): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/agreement/${agreementId}/sign`, { name, agree: true }, { context: skipGlobalErrorDialog() });
  }

  /** A plain link: the secret in the address is the only credential, so the browser can open or save the file itself. */
  pdfUrl(token: string, kind: 'quote' | 'invoice' | 'receipt' | 'agreement' | 'creditnote', id: number): string {
    return `${this.api}/portal/${token}/pdf/${kind}/${id}`;
  }

  pay(token: string, amount: number): Observable<PortalOrder> {
    return this.http.post<PortalOrder>(`${this.api}/portal/${token}/pay`, { amount }, { context: skipGlobalErrorDialog() });
  }

  attempt(token: string, attemptId: number): Observable<{ status: string; amount: number }> {
    return this.http.get<{ status: string; amount: number }>(`${this.api}/portal/${token}/pay/${attemptId}`, { context: skipGlobalErrorDialog() });
  }

  simulate(token: string, attemptId: number): Observable<{ status: string; amount: number }> {
    return this.http.post<{ status: string; amount: number }>(`${this.api}/portal/${token}/pay/${attemptId}/simulate`, {}, { context: skipGlobalErrorDialog() });
  }

  links(eventId: number): Observable<PortalLinkRow[]> {
    return this.http.get<PortalLinkRow[]>(`${this.api}/PortalLinks`, { params: { eventId } });
  }

  createLink(eventsId: number, days: number): Observable<{ portalLinkId: number; token: string; expiresAt: string }> {
    return this.http.post<{ portalLinkId: number; token: string; expiresAt: string }>(`${this.api}/PortalLinks`, { eventsId, days }, { context: skipGlobalErrorDialog() });
  }

  revoke(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/PortalLinks/${id}/revoke`, {});
  }

  settings(): Observable<PortalSettings> {
    return this.http.get<PortalSettings>(`${this.api}/Settings/portal`);
  }

  saveSettings(body: { enabled: boolean; advancePercent: number }): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/portal`, body, { context: skipGlobalErrorDialog() });
  }
}
