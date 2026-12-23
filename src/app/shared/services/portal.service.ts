import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { SheetBooking, SheetContent } from './function-sheets.service';

// ---- what the customer sees --------------------------------------------------------------------

/** amount includes GST; taxable is before it (the lines add up to the Subtotal); discountPercent is the line's discount (review P-5). */
export interface PortalLine { description: string; quantity: number; unit: string | null; unitPrice: number; gstRate: number; amount: number; discountPercent?: number; taxable?: number; }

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
  /** True while the quote is open (even past its date): the customer may ask for changes, or decline it while it is valid. */
  canRespond?: boolean;
  /** The customer's own last answer (G-14). */
  answer?: PortalAnswer | null;
}

export interface PortalAnswer { kind: 'changes' | 'decline'; message: string | null; at: string; }

export interface PortalView {
  business: string;
  phone: string | null;
  email: string | null;
  event: { guestName: string | null; eventDate: string | null; eventEndDate: string | null; venues: string[]; slots: string[]; guestCount: number | null; status: string | null; eventType: string | null; /** "Menu" or "Occasion": venues use event types for either. */ eventTypeLabel: string };
  quote: PortalQuote | null;
  invoices: { invoiceId: number; number: string; invoiceDate: string; dueDate: string | null; total: number }[];
  money: {
    billed: number; received: number; balance: number; overdue: number; status: string;
    plan: { label: string; amount: number; dueDate: string; state: string; unpaid: number }[];
    /** `tds`: tax the customer deducted on that payment; it counts as received, so the rows add up to `received` with it (CON-6). */
    payments: { paymentId: number; receivedOn: string; kind: string; amount: number; mode: string; receiptNumber: string | null; tds?: number }[];
  };
  functionSheet: { version: number; issuedAt: string; content: SheetContent; booking: SheetBooking } | null;
  canPay: boolean;
  gateway: string;
  suggestedAmount: number;
  advancePercent: number;
  linkExpiresAt: string;
  agreement: PortalAgreement | null;
  creditNotes: { creditNoteId: number; number: string; creditDate: string; invoiceNumber: string; total: number }[];
  /** Set when the venue has a logo; goes on the logo's address. */
  logoVersion: string | null;
  /** G-40: the same customer's other bookings still to come, as a summary (each opens through its own link). */
  otherBookings?: { guestName: string | null; eventDate: string | null; eventEndDate: string | null; venues: string[]; status: string; stillToPay: number }[];
  /** Whether the customer gets WhatsApp updates; null when there is no customer record to hold the choice. */
  messagesOn: boolean | null;
  /** The venue's cancellation steps, most days first; empty when it has none (review GL-15). */
  cancellation?: { daysBefore: number; chargePercent: number }[];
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

/** One thing done through a customer link (newest first; the API serves the latest 100). */
export interface PortalLogRow { at: string; action: string; details: string | null; ipAddress: string | null; }

/** What each recorded action means to the person reading it. An action this list does not know is shown as it was recorded. */
const PORTAL_ACTION_WORDS: Record<string, string> = {
  'viewed': 'Opened the page',
  'quote.accepted': 'Accepted the quote',
  'quote.changes_requested': 'Asked for changes to the quote',
  'quote.declined': 'Declined the quote',
  'agreement.signed': 'Signed the agreement',
  'pdf': 'Downloaded a document',
  'calendar': 'Added the booking to a calendar',
  'payment.started': 'Started a payment',
  'payment.received': 'Payment received',
  'messages.on': 'Turned WhatsApp updates on',
  'messages.off': 'Turned WhatsApp updates off',
};

export function portalActionText(action: string): string {
  return PORTAL_ACTION_WORDS[action] ?? action;
}

/** Where a link can be sent for a booking; a `...Problem` says why that channel cannot be used, `problem` stops both. */
export interface PortalSendOptions { phone: string | null; whatsAppProblem: string | null; email: string | null; emailProblem: string | null; problem: string | null; }

/** A link made and sent: its address (shown once) and how the sending went (Sent, Pending, Failed). */
export interface PortalLinkSent { portalLinkId: number; url: string; expiresAt: string; channel: 'whatsapp' | 'email'; sentTo: string | null; status: string; error: string | null; sendsAt: string | null; }

/** The venue's privacy notice, with its public contact (shown when a customer link has expired: review, UI improvement 18). */
export interface PublicNotice { business: string; text: string; version: number; phone?: string | null; email?: string | null; }

export interface PortalSettings { enabled: boolean; advancePercent: number; gateway: string; onlinePaymentReady: boolean; }

/** The customer portal: the customer's own page (reached only by its private link) and the staff screens that manage links. */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  // The portal page shows the API's own message, so the global pop-up is skipped.
  view(token: string): Observable<PortalView> {
    return this.http.get<PortalView>(`${this.api}/portal/${token}`, { context: skipGlobalErrorDialog() });
  }

  accept(token: string, quoteId: number, name: string): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/quote/accept`, { quoteId, name, agree: true }, { context: skipGlobalErrorDialog() });
  }

  /** G-14: ask for changes to the quote (it stays open) or decline it. */
  respond(token: string, quoteId: number, kind: 'changes' | 'decline', name: string, message: string): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/quote/respond`, { quoteId, kind, name, message }, { context: skipGlobalErrorDialog() });
  }

  sign(token: string, agreementId: number, name: string): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/agreement/${agreementId}/sign`, { name, agree: true }, { context: skipGlobalErrorDialog() });
  }

  /** A plain link: the secret in the address is the only credential, so the browser can open or save the file itself. */
  /** G-40: this booking as a calendar file (the secret is the credential, as for the PDFs). */
  calendarUrl(token: string): string {
    return `${this.api}/portal/${token}/calendar.ics`;
  }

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

  links(eventId: number, quiet = false): Observable<PortalLinkRow[]> {
    return this.http.get<PortalLinkRow[]>(`${this.api}/PortalLinks`, { params: { eventId }, ...(quiet ? { context: skipGlobalErrorDialog() } : {}) });
  }

  createLink(eventsId: number, days: number): Observable<{ portalLinkId: number; token: string; expiresAt: string }> {
    return this.http.post<{ portalLinkId: number; token: string; expiresAt: string }>(`${this.api}/PortalLinks`, { eventsId, days }, { context: skipGlobalErrorDialog() });
  }

  /** The venue's privacy notice (the customer page shows it). */
  privacy(): Observable<PublicNotice> {
    return this.http.get<PublicNotice>(`${this.api}/public/privacy`, { context: skipGlobalErrorDialog() });
  }

  /** The customer turns WhatsApp updates off (or back on) themselves. */
  setMessages(token: string, on: boolean): Observable<void> {
    return this.http.post<void>(`${this.api}/portal/${token}/messages`, { on }, { context: skipGlobalErrorDialog() });
  }

  /** Which channels can carry a link for this booking, and why not when one cannot. */
  sendOptions(eventId: number): Observable<PortalSendOptions> {
    return this.http.get<PortalSendOptions>(`${this.api}/PortalLinks/send-options`, { params: { eventId }, context: skipGlobalErrorDialog() });
  }

  /** Makes a new link and sends it by WhatsApp or email (the API's refusal text is shown by the caller). */
  /** What was done through one link (the booking must be one the caller may see). */
  linkLog(id: number): Observable<PortalLogRow[]> {
    return this.http.get<PortalLogRow[]>(`${this.api}/PortalLinks/${id}/log`, { context: skipGlobalErrorDialog() });
  }

  sendLink(body: { eventsId: number; channel: 'whatsapp' | 'email'; to?: string | null }): Observable<PortalLinkSent> {
    return this.http.post<PortalLinkSent>(`${this.api}/PortalLinks/send`, body, { context: skipGlobalErrorDialog() });
  }

  revoke(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/PortalLinks/${id}/revoke`, {});
  }

  settings(quiet = false): Observable<PortalSettings> {
    return this.http.get<PortalSettings>(`${this.api}/Settings/portal`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  saveSettings(body: { enabled: boolean; advancePercent: number }): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/portal`, body, { context: skipGlobalErrorDialog() });
  }
}
