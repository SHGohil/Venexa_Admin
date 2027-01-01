import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** The GST slabs a line may use. */
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];
/** What a price can be for. An item with another unit (from the Excel import) keeps its own. */
export const UNITS = ['event', 'slot', 'plate', 'guest', 'hour', 'day', 'each'];
/** The highest price the API takes (Gst.MaxUnitPrice). */
export const MAX_PRICE = 100000000;

/** What a printed function sheet's or payment receipt's heading shows of the venue (GET Settings/letterhead). */
export interface Letterhead {
  tradeName: string | null;
  legalName: string | null;
  phone: string | null;
  city: string | null;
  pincode: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  stateName?: string | null;
  email?: string | null;
  gstin?: string | null;
}

export interface BusinessProfile {
  legalName: string | null;
  tradeName: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  pincode: string | null;
  stateCode: string | null;
  stateName: string;
  gstin: string | null;
  pan: string | null;
  phone: string | null;
  email: string | null;
  bankDetails: string | null;
  defaultTerms: string | null;
  creditNotePrefix?: string;
  quoteValidDays: number;
  holdDays: number;
  quotePrefix: string;
  invoicePrefix: string;
  receiptPrefix: string;
  isReadyForQuotes: boolean;
  /** Changes whenever the logo does; null when there is no logo. */
  logoVersion: string | null;
  /** GST on advances: the first day it applies (yyyy-mm-dd...), or null when it is off. */
  advanceGstFrom: string | null;
  refundVoucherPrefix: string;
  /** E-invoicing: the first day B2B invoices and credit notes need an IRN, or null when it is off. */
  eInvoiceFrom?: string | null;
}

/** Whether a document needs an e-invoice IRN: not at all, still waiting, or registered on the IRP. */
export type EInvoiceStatus = 'NotNeeded' | 'Pending' | 'Registered';
export type EInvoiceKind = 'Invoices' | 'CreditNotes';

/** The IRP's answer, as recorded against an invoice or credit note. */
export interface IrnWrite { irn: string; ackNumber: string; ackDate: string | null; signedQrCode: string; }

export interface StateRow {
  code: string;
  name: string;
}

export interface RateItem {
  rateItemId: number;
  name: string;
  category: string | null;
  unit: string;
  unitPrice: number;
  gstRate: number;
  sacCode: string | null;
  isActive: boolean;
}

export interface RateItemWrite {
  name: string;
  category?: string | null;
  unit?: string | null;
  unitPrice: number;
  gstRate: number;
  sacCode?: string | null;
  isActive?: boolean;
}

export interface QuoteLineWrite {
  description: string;
  sacCode?: string | null;
  unit?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
}

export interface QuoteLineView extends QuoteLineWrite {
  quoteLineId: number;
  position: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export type QuoteStatus = 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Superseded' | 'Expired';

export interface QuoteRow {
  quoteId: number;
  eventsId: number;
  number: string;
  version: number;
  status: QuoteStatus;
  validUntil: string;
  customerName: string | null;
  eventDate: string | null;
  total: number;
  createdDate: string | null;
}

export interface QuoteDetail {
  quoteId: number;
  eventsId: number;
  number: string;
  version: number;
  status: QuoteStatus;
  validUntil: string;
  placeOfSupplyState: string;
  placeOfSupplyName: string;
  intraState: boolean;
  customerName: string | null;
  customerGstin: string | null;
  customerAddress: string | null;
  notes: string | null;
  terms: string | null;
  lines: QuoteLineView[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  createdByName: string | null;
  createdDate: string | null;
  sentAt: string | null;
  decidedAt: string | null;
  eventGuest: string | null;
  eventPhone: string | null;
  eventDate: string | null;
  /** G-27: what happened to this version, oldest first (from the API's audit trail). */
  history?: QuoteHistoryItem[];
  /** G-14: the customer's own last answer on their page. */
  customerAnswer?: CustomerQuoteAnswer | null;
  /** A draft only: goes back with a save, which is refused when someone else changed the draft since (QUO-02). */
  draftVersion?: string | null;
  /** The live invoice made from an accepted quote: no second one until it is cancelled (QUO-03). */
  invoice?: { invoiceId: number; number: string; canOpen: boolean } | null;
}

export interface RepriceLine { quoteLineId: number; description: string; was: number; now: number; rule: string | null; }
export interface StaleDraft {
  quoteId: number; number: string; version: number; eventsId: number; guestName: string | null; eventDate: string | null;
  pricedAt: string | null; lines: RepriceLine[];
}

export interface QuoteHistoryItem { at: string; what: string; who: string | null; details: string | null; }
export interface CustomerQuoteAnswer { kind: 'changes' | 'decline'; name: string | null; message: string | null; at: string; }

export interface QuoteWrite {
  eventsId: number;
  validUntil?: string | null;
  placeOfSupplyState?: string | null;
  customerName?: string | null;
  customerGstin?: string | null;
  customerAddress?: string | null;
  notes?: string | null;
  terms?: string | null;
  lines?: QuoteLineWrite[];
  draftVersion?: string | null;
}

export interface QuotePreview {
  intraState: boolean;
  placeOfSupplyState: string;
  lines: { taxable: number; cgst: number; sgst: number; igst: number }[];
  totals: { subtotal: number; cgst: number; sgst: number; igst: number; roundOff: number; total: number };
}

export interface EventChoice {
  eventsId: number;
  guestName: string | null;
  phonenumber: string | null;
  eventDate: string | null;
  /** A booking that cannot be quoted, so not chosen either (QUO-05). */
  closed: 'Lost' | 'Cancelled' | null;
}

export type InvoiceStatus = 'Issued' | 'Cancelled';

export interface InvoiceRow {
  invoiceId: number;
  eventsId: number;
  number: string;
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate: string | null;
  customerName: string | null;
  total: number;
  eventDate: string | null;
  /** G-07: for an issued invoice, what it owes after its credit notes, what is paid (oldest invoice first) and what is left. */
  owed?: number | null;
  paid?: number | null;
  balance?: number | null;
  eInvoiceStatus?: EInvoiceStatus;
}

export interface InvoiceSettled { owed: number; paid: number; balance: number; }

/** An issued invoice. It carries its own copy of the seller and customer details, so it never changes. */
export interface InvoiceDetail {
  invoiceId: number;
  eventsId: number;
  quoteId: number | null;
  quoteNumber: string | null;
  number: string;
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate: string | null;
  sellerName: string | null;
  sellerGstin: string | null;
  sellerPan: string | null;
  sellerAddress: string | null;
  sellerContact: string | null;
  sellerStateCode: string;
  bankDetails: string | null;
  placeOfSupplyState: string;
  placeOfSupplyName: string;
  intraState: boolean;
  customerName: string | null;
  customerGstin: string | null;
  customerAddress: string | null;
  notes: string | null;
  terms: string | null;
  lines: QuoteLineView[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  createdDate: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  eventGuest: string | null;
  eventPhone: string | null;
  eventDate: string | null;
  /** G-07: this invoice's own settlement (null for a cancelled one). */
  settlement?: InvoiceSettled | null;
  eInvoiceStatus?: EInvoiceStatus;
  irn?: string | null;
  irnAckNumber?: string | null;
  irnAckDate?: string | null;
  /** Registered less than 24 hours ago, so the IRP still lets its IRN be cancelled. */
  irnCancellable?: boolean;
}

/** Business profile, rate card, quotes and invoices. */
/** The next counter of each document series this financial year; the business profile formats them with the prefixes typed. */
export interface NextNumbers { financialYear: string; quote: number; invoice: number; receipt: number; }

@Injectable({ providedIn: 'root' })
export class BillingService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  // business profile
  business(quiet = false): Observable<BusinessProfile> {
    return this.http.get<BusinessProfile>(`${this.api}/Settings/business`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  /** The venue's name, phone and town for a printed function sheet's heading; needs only functionsheets.view (review CON-1). */
  letterhead(quiet = false): Observable<Letterhead> {
    return this.http.get<Letterhead>(`${this.api}/Settings/letterhead`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  /** The counter each document series would use next this financial year (review, UI improvement 15). */
  nextNumbers(): Observable<NextNumbers> {
    return this.http.get<NextNumbers>(`${this.api}/Settings/next-numbers`, { context: skipGlobalErrorDialog() });
  }

  saveBusiness(body: Partial<BusinessProfile>): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/business`, body);
  }

  /** GST on advances: its own call, so a business-profile save never switches it off. `from` null turns it off. */
  saveAdvanceGst(from: string | null, refundVoucherPrefix: string): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/advance-gst`, { from, refundVoucherPrefix });
  }

  /** E-invoicing: its own call, like GST on advances. `from` null turns it off. */
  saveEInvoice(from: string | null): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/e-invoice`, { from }, { context: skipGlobalErrorDialog() });
  }

  /** The invoice or credit note as the IRP's e-invoice JSON; pin and place fill what the customer's address lacks. */
  eInvoiceJson(kind: EInvoiceKind, id: number, pin?: string, place?: string): Observable<Blob> {
    let params = new HttpParams();
    if (pin?.trim()) { params = params.set('pin', pin.trim()); }
    if (place?.trim()) { params = params.set('place', place.trim()); }
    return this.http.get(`${this.api}/${kind}/${id}/einvoice`, { params, responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  /** Records the IRP's answer; the API checks its signed QR code names this document. */
  recordIrn(kind: EInvoiceKind, id: number, body: IrnWrite): Observable<void> {
    return this.http.post<void>(`${this.api}/${kind}/${id}/irn`, body, { context: skipGlobalErrorDialog() });
  }

  /** The signed QR code as a PNG, to print. */
  irnQr(kind: EInvoiceKind, id: number): Observable<Blob> {
    return this.http.get(`${this.api}/${kind}/${id}/irn-qr`, { responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  /** The venue's logo (PNG or JPEG, 512 KB at most); the answer's version goes on the image address. */
  uploadLogo(file: File): Observable<{ version: string; width: number; height: number }> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<{ version: string; width: number; height: number }>(`${this.api}/Settings/logo`, form, { context: skipGlobalErrorDialog() });
  }

  removeLogo(): Observable<void> {
    return this.http.delete<void>(`${this.api}/Settings/logo`);
  }

  /** Where the logo is served (anonymous, so an <img> can show it on any page); the version busts the browser's cache. */
  static logoUrl(version: string | null | undefined): string | null {
    return version ? `${environment.backendAPIURL}/public/logo?v=${encodeURIComponent(version)}` : null;
  }

  states(): Observable<StateRow[]> {
    return this.http.get<StateRow[]>(`${this.api}/Settings/states`);
  }

  // rate card
  rateItems(activeOnly = false): Observable<RateItem[]> {
    return this.http.get<RateItem[]>(`${this.api}/RateItems`, { params: new HttpParams().set('activeOnly', activeOnly) });
  }

  createRateItem(body: RateItemWrite): Observable<RateItem> {
    return this.http.post<RateItem>(`${this.api}/RateItems`, body);
  }

  updateRateItem(id: number, body: RateItemWrite): Observable<void> {
    return this.http.post<void>(`${this.api}/RateItems/${id}`, body);
  }

  /** The packages and seasonal prices that use an item. */
  rateItemUses(id: number): Observable<{ packages: string[]; seasonalPrices: string[] }> {
    return this.http.get<{ packages: string[]; seasonalPrices: string[] }>(`${this.api}/RateItems/${id}/uses`);
  }

  deleteRateItem(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/RateItems/${id}/delete`, {});
  }

  // quotes
  quotes(status: string, search: string, page: number, pageSize = 50): Observable<{ items: QuoteRow[]; total: number }> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) { params = params.set('status', status); }
    if (search.trim()) { params = params.set('search', search.trim()); }
    return this.http.get<QuoteRow[]>(`${this.api}/Quotes`, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }

  /** One booking's quotes, newest first (for the booking page). */
  quotesForEvent(eventId: number): Observable<QuoteRow[]> {
    return this.http.get<QuoteRow[]>(`${this.api}/Quotes`, { params: new HttpParams().set('eventId', eventId).set('pageSize', 20), context: skipGlobalErrorDialog() });
  }

  quote(id: number, quiet = false): Observable<QuoteDetail> {
    return this.http.get<QuoteDetail>(`${this.api}/Quotes/${id}`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  eventSearch(term: string): Observable<EventChoice[]> {
    return this.http.get<EventChoice[]>(`${this.api}/Quotes/event-search`, { params: new HttpParams().set('q', term) });
  }

  /** `quiet`: the page shows a refusal itself, so the global pop-up is skipped. */
  createQuote(body: QuoteWrite, quiet = false): Observable<QuoteDetail> {
    return this.http.post<QuoteDetail>(`${this.api}/Quotes`, body, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  /** G-19: drafts with lines priced differently from today's rate card for their booking's day. */
  staleDrafts(): Observable<StaleDraft[]> {
    return this.http.get<StaleDraft[]>(`${this.api}/Quotes/stale-drafts`, { context: skipGlobalErrorDialog() });
  }

  /** G-19: a draft takes today's rate card prices (lines with no rate card item are left alone). */
  repriceQuote(id: number): Observable<QuoteDetail> {
    return this.http.post<QuoteDetail>(`${this.api}/Quotes/${id}/reprice`, {}, { context: skipGlobalErrorDialog() });
  }

  updateQuote(id: number, body: QuoteWrite): Observable<QuoteDetail> {
    return this.http.post<QuoteDetail>(`${this.api}/Quotes/${id}`, body);
  }

  previewQuote(body: QuoteWrite): Observable<QuotePreview> {
    // A half-filled line is refused by the API; the screen just keeps the last good totals, so no error pop-up.
    return this.http.post<QuotePreview>(`${this.api}/Quotes/preview`, body, { context: skipGlobalErrorDialog() });
  }

  moveQuote(id: number, action: 'send' | 'accept' | 'reject'): Observable<void> {
    return this.http.post<void>(`${this.api}/Quotes/${id}/${action}`, {});
  }

  reviseQuote(id: number): Observable<QuoteDetail> {
    return this.http.post<QuoteDetail>(`${this.api}/Quotes/${id}/revise`, {});
  }

  deleteQuote(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/Quotes/${id}/delete`, {});
  }

  // invoices
  invoices(status: string, search: string, page: number, pageSize = 50): Observable<{ items: InvoiceRow[]; total: number }> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) { params = params.set('status', status); }
    if (search.trim()) { params = params.set('search', search.trim()); }
    return this.http.get<InvoiceRow[]>(`${this.api}/Invoices`, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }

  invoicesForEvent(eventId: number): Observable<InvoiceRow[]> {
    return this.http.get<InvoiceRow[]>(`${this.api}/Invoices`, { params: new HttpParams().set('eventId', eventId).set('pageSize', 100) });
  }

  invoice(id: number): Observable<InvoiceDetail> {
    return this.http.get<InvoiceDetail>(`${this.api}/Invoices/${id}`);
  }

  issueInvoice(quoteId: number, dueDate?: string | null): Observable<InvoiceDetail> {
    return this.http.post<InvoiceDetail>(`${this.api}/Invoices`, { quoteId, dueDate: dueDate || null });
  }

  cancelInvoice(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.api}/Invoices/${id}/cancel`, { reason });
  }
}
