import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type SheetState = 'Not started' | 'Draft' | 'Issued' | 'Needs reissue';

export interface SheetListRow {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  guestCount: number | null;
  venues: string;
  state: SheetState;
  issuedVersion: number;
}

export interface SheetTiming { label: string | null; time: string | null; }
export interface SheetMenuLine { section: string | null; item: string | null; notes: string | null; }
export interface SheetCount { meal: string | null; foodType: string | null; guests: number; }

export interface SheetContent {
  setupStyle: string | null;
  layoutNotes: string | null;
  timings: SheetTiming[];
  menu: SheetMenuLine[];
  counts: SheetCount[];
  kitchenNotes: string | null;
  decorNotes: string | null;
  specialRequests: string | null;
  onDayContactName: string | null;
  onDayContactPhone: string | null;
}

export interface SheetBooking {
  eventDate: string | null;
  eventEndDate: string | null;
  guestName: string | null;
  phone: string | null;
  eventType: string | null;
  foodType: string | null;
  guestCount: number | null;
  statusId: number | null;
  status: string | null;
  salesExecutive: string | null;
  venues: string[];
  slots: string[];
}

export interface IssuedSheet {
  version: number;
  issuedAt: string;
  issuedByName: string | null;
  note: string | null;
  content: SheetContent;
  booking: SheetBooking;
}

export interface SheetVersionRow {
  version: number;
  issuedAt: string;
  issuedByName: string | null;
  note: string | null;
}

export interface SheetDetail {
  eventsId: number;
  booking: SheetBooking;
  draft: SheetContent;
  state: SheetState;
  issuedVersion: number;
  changes: string[];
  issued: IssuedSheet | null;
  versions: SheetVersionRow[];
  modifiedDate: string | null;
  canIssue: boolean;
}

export interface MenuItem {
  menuItemId: number;
  name: string;
  category: string | null;
  isActive: boolean;
}

/** Function sheets: the one page the kitchen, set-up team and front desk work from. */
@Injectable({ providedIn: 'root' })
export class FunctionSheetsService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  list(from: string, to: string): Observable<SheetListRow[]> {
    return this.http.get<SheetListRow[]>(`${this.api}/FunctionSheets`, { params: new HttpParams().set('from', from).set('to', to) });
  }

  get(eventId: number): Observable<SheetDetail> {
    return this.http.get<SheetDetail>(`${this.api}/FunctionSheets/event/${eventId}`);
  }

  version(eventId: number, version: number): Observable<IssuedSheet> {
    return this.http.get<IssuedSheet>(`${this.api}/FunctionSheets/event/${eventId}/version/${version}`);
  }

  // The screen shows the API's own message in a dialog, so the global pop-up is skipped for saves.
  save(eventId: number, content: SheetContent): Observable<SheetDetail> {
    return this.http.put<SheetDetail>(`${this.api}/FunctionSheets/event/${eventId}`, content, { context: skipGlobalErrorDialog() });
  }

  issue(eventId: number, note: string | null): Observable<SheetDetail> {
    return this.http.post<SheetDetail>(`${this.api}/FunctionSheets/event/${eventId}/issue`, { note }, { context: skipGlobalErrorDialog() });
  }

  dishes(): Observable<MenuItem[]> {
    return this.http.get<MenuItem[]>(`${this.api}/MenuItems`);
  }
}
