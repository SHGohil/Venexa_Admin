import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type PaymentKind = 'Payment' | 'Deposit' | 'Refund' | 'DepositRefund';
export type PaymentStatus = 'Unpaid' | 'Part paid' | 'Paid' | 'Overdue';

export interface PaymentListRow {
  paymentId: number; eventsId: number; guestName: string | null; eventDate: string | null; invoiceNumber: string | null;
  kind: PaymentKind; amount: number; receivedOn: string; modeName: string; reference: string | null; receiptNumber: string | null;
  status: 'Recorded' | 'Reversed'; recordedByName: string | null;
  /** TDS the customer deducted from this payment (on top of the amount that arrived). */
  tdsAmount?: number;
}

/** One page of the period's rows; the totals are the whole period's rows that still count, whatever the kind filter. */
export interface PaymentsPage { items: PaymentListRow[]; total: number; received: number; refunded: number; depositsHeld: number; tdsDeducted?: number; }

/** A section customers deduct TDS under, with the rate it usually carries (null: staff enter the amount). */
export interface TdsSection { code: string; label: string; rate: number | null; }

export interface PaymentMode {
  paymentModeId: number;
  name: string;
  isActive: boolean;
}

export interface PaymentRow {
  paymentId: number;
  eventsId: number;
  invoiceId: number | null;
  invoiceNumber: string | null;
  kind: PaymentKind;
  amount: number;
  receivedOn: string;
  modeName: string;
  reference: string | null;
  notes: string | null;
  receiptNumber: string | null;
  status: 'Recorded' | 'Reversed';
  recordedByName: string | null;
  createdDate: string | null;
  reversedAt: string | null;
  reverseReason: string | null;
  /** GST inside an advance (or its refund), when GST on advances applies. */
  advanceTax?: number | null;
  /** TDS the customer deducted; the customer is credited with amount + tdsAmount. 0 when none. */
  tdsAmount?: number;
  tdsSection?: string | null;
  tdsDeductorTan?: string | null;
  /** The customer's TDS certificate (Form 16A); null while it is pending. */
  tdsCertificateNumber?: string | null;
  tdsCertificateDate?: string | null;
  /** For a refund sent back through the payment gateway: the online payment (or deposit) row it came from. */
  refundOfPaymentId?: number | null;
  /** Where that gateway refund stands; null for every other row. */
  gatewayRefundStatus?: GatewayRefundStatus | null;
  /** An online payment or deposit that can still go back through the gateway switched on now. */
  gatewayRefundable?: boolean;
}

/**
 * A refund sent back through the payment gateway: Requested (asked, no answer yet), Pending (accepted, on its way to the customer's
 * bank), Processed (back with the customer) or Failed (refused or failed: the row is reversed and no longer counts).
 */
export type GatewayRefundStatus = 'Requested' | 'Pending' | 'Processed' | 'Failed';

export interface PlanStep {
  label: string;
  amount: number;
  dueDate: string;
  state: 'Paid' | 'Due' | 'Overdue';
  /** What the money received does not yet cover (money pays the instalments in date order): 0 when Paid. */
  unpaid: number;
}

/** Everything about money for one event. */
export interface EventLedger {
  eventsId: number;
  guestName: string | null;
  phonenumber: string | null;
  eventDate: string | null;
  quoted: number | null;
  invoiced: number;
  billed: number;
  received: number;
  refunded: number;
  depositHeld: number;
  balance: number;
  overdue: number;
  status: PaymentStatus;
  plan: PlanStep[];
  payments: PaymentRow[];
  credited: number;
  /** The part of the bill before GST (subtotal / total), for suggesting TDS; null with no quote or invoice. */
  taxableShare?: number | null;
  /** The booking's version (base64), sent back when the booking is moved from this page so a stale move is refused. */
  rowVersion?: string | null;
  eventStatusId?: number | null;
  /** For a cancelled booking: the refund due, what was refunded since, and what is left of it. */
  cancellationRefund?: { due: number; refunded: number; left: number } | null;
  /** The day the booking was made (India); null for an old booking without one. */
  bookedOn?: string | null;
}

export interface OutstandingRow {
  eventsId: number;
  guestName: string | null;
  phonenumber: string | null;
  eventDate: string | null;
  billed: number;
  received: number;
  balance: number;
  overdue: number;
  status: PaymentStatus;
  nextDue: string | null;
}

export interface PaymentReceipt {
  paymentId: number;
  eventsId: number;
  kind: PaymentKind;
  amount: number;
  receivedOn: string;
  modeName: string;
  reference: string | null;
  notes: string | null;
  receiptNumber: string | null;
  status: 'Recorded' | 'Reversed';
  reverseReason: string | null;
  recordedByName: string | null;
  invoiceNumber: string | null;
  customerName: string | null;
  customerGstin: string | null;
  customerAddress: string | null;
  phonenumber: string | null;
  eventDate: string | null;
  billed: number;
  received: number;
  balance: number;
  /** TDS the customer deducted from this payment, the section and the customer's TAN. */
  tdsAmount?: number;
  tdsSection?: string | null;
  tdsDeductorTan?: string | null;
  /** For an advance (or its refund) that GST was worked out on: the place of supply and the tax inside it, by rate. */
  placeOfSupplyState?: string | null;
  placeOfSupplyName?: string | null;
  taxes?: PaymentTaxRow[];
}

export interface PaymentTaxRow {
  gstRate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface PaymentWrite {
  eventsId: number;
  invoiceId?: number | null;
  paymentModeId: number;
  kind: PaymentKind;
  amount: number;
  receivedOn?: string | null;
  reference?: string | null;
  notes?: string | null;
  /**
   * Idempotency key (a GUID) of the form that sent it, the same on every retry of that form (F8). When a payment with this
   * key is already recorded, the API answers 200 with that payment, in the same shape as the 201, instead of recording another.
   */
  requestId?: string | null;
  /** TDS the customer deducted from a payment, the section and rate it used, and its TAN. */
  tdsAmount?: number | null;
  tdsSection?: string | null;
  tdsRate?: number | null;
  tdsDeductorTan?: string | null;
  /** Why more is given back than is left of a cancelled booking's refund; the API asks for it only then. */
  aboveDueReason?: string | null;
}

export interface InstalmentWrite {
  label: string;
  amount: number;
  dueDate: string;
}

/** Payments ledger: money received, deposits held and refunds, per event. */
@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  modes(): Observable<PaymentMode[]> {
    return this.http.get<PaymentMode[]>(`${this.api}/PaymentModes`);
  }

  eventSearch(term: string): Observable<{ eventsId: number; guestName: string | null; phonenumber: string | null; eventDate: string | null }[]> {
    return this.http.get<any[]>(`${this.api}/Payments/event-search`, { params: { q: term } });
  }

  /** G-08: every payment, deposit and refund of a period across bookings, one page, with the period's totals. */
  period(from: string, to: string, kind: PaymentKind | '' , page: number, pageSize: number): Observable<PaymentsPage> {
    const params: Record<string, string | number> = { from, to, page, pageSize };
    if (kind) { params['kind'] = kind; }
    return this.http.get<PaymentsPage>(`${this.api}/Payments`, { params, context: skipGlobalErrorDialog() });
  }

  outstanding(): Observable<OutstandingRow[]> {
    return this.http.get<OutstandingRow[]>(`${this.api}/Payments/outstanding`);
  }

  ledger(eventId: number, quiet = false): Observable<EventLedger> {
    return this.http.get<EventLedger>(`${this.api}/Payments/event/${eventId}`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  receipt(id: number, quiet = false): Observable<PaymentReceipt> {
    return this.http.get<PaymentReceipt>(`${this.api}/Payments/${id}`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  // The screens show the API's own message in a dialog, so the global pop-up is skipped for these.
  /** Records a payment, deposit, refund or deposit return. 201 (recorded now) and 200 (already recorded under this
   *  `requestId`) both arrive here as the recorded row. */
  record(body: PaymentWrite): Observable<PaymentRow> {
    return this.http.post<PaymentRow>(`${this.api}/Payments`, body, { context: skipGlobalErrorDialog() });
  }

  tdsSections(): Observable<TdsSection[]> {
    return this.http.get<TdsSection[]>(`${this.api}/Payments/tds-sections`);
  }

  /** The customer's TDS certificate (Form 16A) arrived; a blank number marks it pending again. */
  saveTdsCertificate(id: number, body: { number: string | null; date: string | null; deductorTan: string | null }): Observable<void> {
    return this.http.post<void>(`${this.api}/Payments/${id}/tds-certificate`, body, { context: skipGlobalErrorDialog() });
  }

  /** Sends money from an online payment (or deposit) back through the payment gateway and records the refund. 409 with the reason
   *  when it cannot go back or the gateway refused; 200 with the same refund when `requestId` was already used. */
  gatewayRefund(id: number, body: { amount: number; notes: string | null; requestId: string; aboveDueReason?: string | null }): Observable<PaymentRow> {
    return this.http.post<PaymentRow>(`${this.api}/Payments/${id}/gateway-refund`, body, { context: skipGlobalErrorDialog() });
  }

  reverse(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.api}/Payments/${id}/reverse`, { reason }, { context: skipGlobalErrorDialog() });
  }

  savePlan(eventId: number, instalments: InstalmentWrite[]): Observable<EventLedger> {
    return this.http.put<EventLedger>(`${this.api}/Payments/event/${eventId}/plan`, { instalments }, { context: skipGlobalErrorDialog() });
  }
}
