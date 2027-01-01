import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface TdsSectionOption { code: string; label: string; rate: number | null; }
export interface VendorOptions { categories: string[]; tdsSections: TdsSectionOption[]; }

export interface VendorRow {
  vendorId: number;
  name: string;
  category: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  pan: string | null;
  notes: string | null;
  isActive: boolean;
  bills: number;
  billed: number;
  /** Bills not cancelled less what was paid and the TDS kept back. */
  owed: number;
  /** Advances (with their TDS) paid to the vendor and not yet counted against a bill. */
  advances: number;
  /** Not linked with Aadhaar: TDS is then 20%, as with no PAN. */
  panInoperative?: boolean;
}

export interface VendorWrite {
  name: string;
  category: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  panInoperative?: boolean;
  notes?: string | null;
  isActive?: boolean;
}

export interface VendorPaymentRow {
  vendorPaymentId: number;
  paidOn: string;
  amount: number;
  tdsAmount: number;
  tdsSection: string | null;
  tdsRate: number | null;
  mode: string;
  reference: string | null;
  status: 'Recorded' | 'Reversed';
  reverseReason: string | null;
  /** Paid as an advance before the bill and counted against it later: it can be moved back off the bill. */
  wasAdvance: boolean;
}

/** Money paid to a vendor for a booking with no bill against it yet. */
export interface VendorAdvanceRow {
  vendorId: number;
  vendorName: string;
  vendorPan: string | null;
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  payment: VendorPaymentRow;
}

export interface VendorBillRow {
  vendorBillId: number;
  vendorId: number;
  vendorName: string;
  vendorGstin: string | null;
  vendorPan: string | null;
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  category: string;
  billNumber: string;
  billDate: string;
  description: string | null;
  taxable: number;
  gst: number;
  roundOff: number;
  total: number;
  status: 'Recorded' | 'Cancelled';
  cancelReason: string | null;
  paid: number;
  tds: number;
  due: number;
  payments: VendorPaymentRow[];
  panInoperative?: boolean;
}

/** An event's income and vendor cost, both before GST. */
export interface EventCosts {
  eventsId: number;
  revenue: number;
  revenueBasis: 'Invoiced' | 'Quoted' | 'Not priced' | 'Lost';
  cost: number;
  margin: number;
  marginPercent: number | null;
  owed: number;
  bills: VendorBillRow[];
  /** Advances (with their TDS) not yet counted against a bill. */
  advancesHeld: number;
  advances: VendorAdvanceRow[];
}

export interface VendorBillWrite {
  eventsId: number;
  vendorId: number;
  category?: string | null;
  billNumber: string;
  billDate: string;
  description?: string | null;
  taxable: number;
  gst: number;
  roundOff: number;
  requestId: string;
}

export interface VendorPaymentWrite {
  /** Null: today. */
  paidOn: string | null;
  amount: number;
  tdsAmount: number;
  tdsSection: string | null;
  tdsRate: number | null;
  paymentModeId: number;
  reference: string | null;
  requestId: string;
}

export interface VendorAdvanceWrite extends VendorPaymentWrite {
  eventsId: number;
  vendorId: number;
}

export interface MarginRow {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  eventStatusId: number | null;
  revenue: number;
  revenueBasis: string;
  cost: number;
  margin: number;
  marginPercent: number | null;
}

export interface TdsPayableRow {
  vendorPaymentId: number;
  /** The bill's day when it came before the payment, otherwise the payment's: the TDS month, quarter and deposit date follow it. */
  deductedOn: string;
  paidOn: string;
  vendorName: string;
  pan: string | null;
  panInoperative?: boolean;
  /** "Advance" for a payment with no bill yet. */
  billNumber: string;
  billTaxable: number | null;
  paid: number;
  tds: number;
  section: string | null;
  rate: number | null;
  quarter: string;
  depositDue: string;
  /** The day whose report the row belongs to: the deducted day, or the day the payment was entered when later. */
  reportedOn: string;
  /** Entered in a later month than it was deducted, so its deposit date has probably passed. */
  enteredLate: boolean;
}

export type VendorReport = 'dues' | 'advances' | 'margin' | 'tds';

/** Vendors, their bills for each event, the venue's payments to them, and the margin, dues and TDS reports. */
@Injectable({ providedIn: 'root' })
export class VendorsService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.backendAPIURL}/Vendors`;
  // The screens show the API's own message, so the global pop-up is skipped.
  private readonly quiet = { context: skipGlobalErrorDialog() };

  options(): Observable<VendorOptions> {
    return this.http.get<VendorOptions>(`${this.api}/options`, this.quiet);
  }

  /** Every vendor in use, to choose from. */
  list(): Observable<VendorRow[]> {
    return this.http.get<VendorRow[]>(this.api, this.quiet);
  }

  /** One page of vendors by name, with the total from the API's X-Total-Count header. */
  page(search: string, inactive: boolean, page: number, pageSize: number): Observable<{ items: VendorRow[]; total: number }> {
    return this.http.get<VendorRow[]>(this.api, { params: { search, inactive, page, pageSize }, observe: 'response', ...this.quiet })
      .pipe(map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) })));
  }

  /** The names of the other vendors that already have this GSTIN. */
  sameGstin(gstin: string, except: number | null): Observable<string[]> {
    return this.http.get<string[]>(`${this.api}/same-gstin`, { params: except === null ? { gstin } : { gstin, except }, ...this.quiet });
  }

  create(body: VendorWrite): Observable<VendorRow> {
    return this.http.post<VendorRow>(this.api, body, this.quiet);
  }

  update(id: number, body: VendorWrite): Observable<void> {
    return this.http.put<void>(`${this.api}/${id}`, body, this.quiet);
  }

  forEvent(eventId: number): Observable<EventCosts> {
    return this.http.get<EventCosts>(`${this.api}/event/${eventId}`, this.quiet);
  }

  addBill(body: VendorBillWrite): Observable<VendorBillRow> {
    return this.http.post<VendorBillRow>(`${this.api}/bills`, body, this.quiet);
  }

  cancelBill(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.api}/bills/${id}/cancel`, { reason }, this.quiet);
  }

  pay(billId: number, body: VendorPaymentWrite): Observable<VendorPaymentRow> {
    return this.http.post<VendorPaymentRow>(`${this.api}/bills/${billId}/pay`, body, this.quiet);
  }

  payAdvance(body: VendorAdvanceWrite): Observable<VendorAdvanceRow> {
    return this.http.post<VendorAdvanceRow>(`${this.api}/advances`, body, this.quiet);
  }

  /** Counts an advance against a bill from the same vendor for the same booking. */
  applyAdvance(paymentId: number, vendorBillId: number): Observable<void> {
    return this.http.post<void>(`${this.api}/payments/${paymentId}/apply`, { vendorBillId }, this.quiet);
  }

  /** Moves an advance back off the bill it was counted against. */
  unapplyAdvance(paymentId: number): Observable<void> {
    return this.http.post<void>(`${this.api}/payments/${paymentId}/unapply`, {}, this.quiet);
  }

  advances(): Observable<VendorAdvanceRow[]> {
    return this.http.get<VendorAdvanceRow[]>(`${this.api}/advances`, this.quiet);
  }

  reversePayment(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.api}/payments/${id}/reverse`, { reason }, this.quiet);
  }

  dues(): Observable<VendorBillRow[]> {
    return this.http.get<VendorBillRow[]>(`${this.api}/dues`, this.quiet);
  }

  margin(from: string, to: string): Observable<MarginRow[]> {
    return this.http.get<MarginRow[]>(`${this.api}/margin`, { params: { from, to }, ...this.quiet });
  }

  tds(from: string, to: string): Observable<TdsPayableRow[]> {
    return this.http.get<TdsPayableRow[]>(`${this.api}/tds`, { params: { from, to }, ...this.quiet });
  }

  /** A report as a spreadsheet file (dues and advances ignore the dates). */
  csv(report: VendorReport, from = '', to = ''): Observable<Blob> {
    const params: Record<string, string> = report === 'dues' || report === 'advances' ? { format: 'csv' } : { from, to, format: 'csv' };
    return this.http.get(`${this.api}/${report}`, { params, responseType: 'blob', ...this.quiet });
  }
}
