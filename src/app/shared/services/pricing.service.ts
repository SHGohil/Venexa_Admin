import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { QuoteLineWrite } from './billing.service';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface PriceRule {
  priceRuleId: number;
  name: string;
  startDate: string;
  endDate: string;
  weekdays: string | null;
  rateItemId: number | null;
  category: string | null;
  percent: number;
  isActive: boolean;
}

export interface PriceRuleWrite {
  name: string;
  startDate: string;
  endDate: string;
  weekdays: string | null;
  rateItemId: number | null;
  category: string | null;
  percent: number;
  isActive: boolean;
}

export interface PackageLine {
  rateItemId: number | null;
  description: string;
  sacCode: string | null;
  unit: string;
  quantity: number;
  perGuest: boolean;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
}

export interface SalesPackage {
  salesPackageId: number;
  name: string;
  description: string | null;
  isActive: boolean;
  lines: PackageLine[];
}

export interface PackageWrite {
  name: string;
  description: string | null;
  isActive: boolean;
  lines: PackageLine[];
}

export interface PricedLines {
  lines: QuoteLineWrite[];
  notes: string[];
}

/** Seasonal price rules, packages, and the priced lines a quote starts from. The server decides every price. */
@Injectable({ providedIn: 'root' })
export class PricingService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  rules(): Observable<PriceRule[]> {
    return this.http.get<PriceRule[]>(`${this.api}/Pricing/rules`);
  }

  createRule(body: PriceRuleWrite): Observable<PriceRule> {
    return this.http.post<PriceRule>(`${this.api}/Pricing/rules`, body);
  }

  updateRule(id: number, body: PriceRuleWrite): Observable<void> {
    return this.http.post<void>(`${this.api}/Pricing/rules/${id}`, body);
  }

  deleteRule(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/Pricing/rules/${id}/delete`, {});
  }

  packages(activeOnly = false): Observable<SalesPackage[]> {
    return this.http.get<SalesPackage[]>(`${this.api}/Pricing/packages`, { params: new HttpParams().set('activeOnly', activeOnly) });
  }

  createPackage(body: PackageWrite): Observable<SalesPackage> {
    return this.http.post<SalesPackage>(`${this.api}/Pricing/packages`, body);
  }

  updatePackage(id: number, body: PackageWrite): Observable<void> {
    return this.http.post<void>(`${this.api}/Pricing/packages/${id}`, body);
  }

  deletePackage(id: number): Observable<void> {
    return this.http.post<void>(`${this.api}/Pricing/packages/${id}/delete`, {});
  }

  /** The quote lines for one rate card item or one package on a booking, priced for its day. */
  lines(eventsId: number, pick: { rateItemId?: number; packageId?: number }): Observable<PricedLines> {
    return this.http.post<PricedLines>(`${this.api}/Pricing/lines`, { eventsId, ...pick });
  }
}
