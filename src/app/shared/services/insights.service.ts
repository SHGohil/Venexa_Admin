import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface InsightStat {
  key: string;
  name: string;
  enquiries: number;
  open: number;
  tentative: number;
  confirmed: number;
  lost: number;
  conversionPercent: number;
  revenue: number;
  averageValue: number;
}

export interface InsightUse { id: number; name: string; used: number; capacity: number; percent: number; }
export interface InsightMoney { month: string; label: string; billed: number; received: number; }
export interface InsightBooked { month: string; label: string; events: number; guests: number; value: number; }
export interface InsightExpected { month: string; label: string; amount: number; }

export interface InsightReport {
  from: string;
  to: string;
  funnel: InsightStat;
  bySource: InsightStat[];
  byExecutive: InsightStat[];
  /** G-39: the same enquiries by event type. */
  byEventType?: InsightStat[];
  lostReasons: { reason: string; count: number }[];
  venueUse: InsightUse[];
  slotUse: InsightUse[];
  months: InsightMoney[];
  totalBilled: number;
  totalReceived: number;
  nextQuarter: InsightBooked[];
  expectedCollections: InsightExpected[];
  overdueNow: number;
}

export interface InsightFilters {
  venues: { venueId: number; name: string }[];
  executives: string[];
}

/** The owner's reports: funnel, sources, team, lost reasons, venue use, money and what is booked next. */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Insights`;

  filters(): Observable<InsightFilters> {
    return this.http.get<InsightFilters>(`${this.api}/filters`);
  }

  report(from: string, to: string, venueId: number | null, executive: string): Observable<InsightReport> {
    let params = new HttpParams().set('from', from).set('to', to);
    if (venueId) { params = params.set('venueId', venueId); }
    if (executive) { params = params.set('executive', executive); }
    // A bad period (too long, backwards) is explained on the page, so no pop-up.
    return this.http.get<InsightReport>(this.api, { params, context: skipGlobalErrorDialog() });
  }
}
