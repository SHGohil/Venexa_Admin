import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface AccountingHistoryRow {
  accountingExportId: number;
  fromDate: string;
  toDate: string;
  format: string;
  invoices: number;
  receipts: number;
  payouts: number;
  exportedByName: string | null;
  exportedAt: string;
}

/** Warnings of one kind under one line that counts them; only a problem needs something done before the import (ACC-03). */
export interface AccountingWarningGroup { problem: boolean; title: string; items: string[]; }

export interface AccountingPreview {
  from: string;
  to: string;
  invoices: number;
  cancelledInvoices: number;
  receipts: number;
  payouts: number;
  invoiced: number;
  received: number;
  paidOut: number;
  ledgersNeeded: string[];
  customers: number;
  warnings: string[];
  warningGroups: AccountingWarningGroup[];
  alreadyExported: AccountingHistoryRow[];
  creditNotes: number;
  credited: number;
  vendorBills: number;
  purchased: number;
  vendorPayments: number;
  paidToVendors: number;
  vendors: number;
}

export interface AccountingMode { paymentModeId: number; name: string; isActive: boolean; tallyLedger: string | null; }

export interface AccountingSettings {
  tallyCompany: string | null;
  tallySalesLedger: string;
  tallyCgstLedger: string;
  tallySgstLedger: string;
  tallyIgstLedger: string;
  tallyRoundOffLedger: string;
  tallyDefaultReceiptLedger: string;
  tallyDepositLedger: string;
  tallyDebtorsGroup: string;
  /** Where TDS customers deducted waits until it is set off ("TDS Receivable"). */
  tallyTdsLedger: string;
  /** Vendors' bills before GST ("Event Expenses"), the input GST on them, TDS kept back from vendors, and the group vendors go under. */
  tallyPurchaseLedger: string;
  tallyInputCgstLedger: string;
  tallyInputSgstLedger: string;
  tallyInputIgstLedger: string;
  tallyTdsPayableLedger: string;
  tallyCreditorsGroup: string;
  modes: AccountingMode[];
  calendarFeedOn: boolean;
  calendarFeedCreatedAt: string | null;
}

export type AccountingSettingsWrite = Partial<Omit<AccountingSettings, 'modes' | 'calendarFeedOn' | 'calendarFeedCreatedAt'>> & {
  modes?: { paymentModeId: number; tallyLedger: string | null }[];
};

/** Files for the accountant (Tally or spreadsheet), the ledger names behind them, and the team calendar link. */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  // The pages show the API's own message, so the global pop-up is skipped.
  preview(from: string, to: string): Observable<AccountingPreview> {
    return this.http.get<AccountingPreview>(`${this.api}/Accounting/preview`, { params: { from, to }, context: skipGlobalErrorDialog() });
  }

  /** The file itself; the caller saves it. */
  download(from: string, to: string, format: 'tally' | 'csv'): Observable<Blob> {
    return this.http.get(`${this.api}/Accounting/export`, { params: { from, to, format }, responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  /** A spreadsheet for GST filing: every invoice and credit note (the register), or the figures added up by SAC code and rate (the summary). */
  gst(from: string, to: string, report: 'register' | 'summary'): Observable<Blob> {
    return this.http.get(`${this.api}/Accounting/gst`, { params: { from, to, report }, responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  /** Every invoice and credit note in these days still waiting for an IRN, as one JSON list for the IRP's bulk upload. */
  eInvoices(from: string, to: string): Observable<Blob> {
    return this.http.get(`${this.api}/Accounting/einvoice`, { params: { from, to }, responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  /** Every TDS customers deducted in these days, with its certificate (Form 16A) or "pending", to match against Form 26AS. */
  tds(from: string, to: string): Observable<Blob> {
    return this.http.get(`${this.api}/Accounting/tds`, { params: { from, to }, responseType: 'blob', context: skipGlobalErrorDialog() });
  }

  history(): Observable<AccountingHistoryRow[]> {
    return this.http.get<AccountingHistoryRow[]>(`${this.api}/Accounting/history`);
  }

  settings(quiet = false): Observable<AccountingSettings> {
    return this.http.get<AccountingSettings>(`${this.api}/Settings/accounting`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  saveSettings(body: AccountingSettingsWrite): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/accounting`, body, { context: skipGlobalErrorDialog() });
  }

  newCalendarFeed(): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(`${this.api}/Settings/calendar-feed`, {});
  }

  calendarFeedOff(): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/calendar-feed/off`, {});
  }

  /** The address a calendar app subscribes to. */
  feedUrl(token: string): string {
    return `${this.api}/calendar-feed/${token}.ics`;
  }
}
