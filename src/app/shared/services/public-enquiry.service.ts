import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface PublicVenue { venueId: number; name: string; description: string | null; }
export interface PublicSlot { eventTimeId: number; name: string; startTime: string | null; endTime: string | null; }
export interface PublicType { eventTypeId: number; name: string; }

export interface PublicInfo {
  business: string;
  intro: string | null;
  venues: PublicVenue[];
  slots: PublicSlot[];
  eventTypes: PublicType[];
  /** What the list asks for: "Occasion", "Menu preference", or both. */
  eventTypeLabel: string;
  /** Set when the venue has a logo; goes on the logo's address. */
  logoVersion: string | null;
}

export interface PublicDay {
  date: string;
  status: 'free' | 'partly' | 'busy' | 'past';
  busySlotIds: number[];
}

export interface PublicAvailability {
  venueId: number;
  month: string;
  days: PublicDay[];
}

export interface PublicEnquiryBody {
  name: string;
  phone: string;
  email?: string | null;
  eventDate: string;
  venueId: number;
  slotIds: number[];
  guests?: number | null;
  eventTypeId?: number | null;
  message?: string | null;
  consent?: boolean;
  website?: string | null;
  /** The token from GET public/form, asked for when the page opened (SEC-1). */
  formToken?: string | null;
}

export interface PublicSettings {
  enabled: boolean;
  venueIds: number[];
  intro: string | null;
  alertPhones: string | null;
}

/** The public enquiry page (no sign-in) and the owner's switches for it. Errors are shown on the page itself. */
@Injectable({ providedIn: 'root' })
export class PublicEnquiryService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  /** The venue's privacy notice, shown under the consent tick box. */
  privacy(): Observable<{ business: string; text: string; version: number }> {
    return this.http.get<{ business: string; text: string; version: number }>(`${this.api}/public/privacy`, { context: skipGlobalErrorDialog() });
  }

  info(): Observable<PublicInfo> {
    return this.http.get<PublicInfo>(`${this.api}/public/info`, { context: skipGlobalErrorDialog() });
  }

  availability(venueId: number, month: string): Observable<PublicAvailability> {
    return this.http.get<PublicAvailability>(`${this.api}/public/availability`, {
      params: new HttpParams().set('venueId', venueId).set('month', month), context: skipGlobalErrorDialog(),
    });
  }

  send(body: PublicEnquiryBody): Observable<{ status: string; reference: number | null }> {
    return this.http.post<{ status: string; reference: number | null }>(`${this.api}/public/enquiry`, body, { context: skipGlobalErrorDialog() });
  }

  /** A signed "page opened" token, sent back with the enquiry: the API's own time, which a script cannot set (SEC-1). */
  form(): Observable<{ token: string }> {
    return this.http.get<{ token: string }>(`${this.api}/public/form`, { context: skipGlobalErrorDialog() });
  }

  settings(quiet = false): Observable<PublicSettings> {
    return this.http.get<PublicSettings>(`${this.api}/Settings/public`, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  saveSettings(body: { enabled: boolean; venueIds: number[]; intro: string | null; alertPhones: string | null }): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/public`, body, { context: skipGlobalErrorDialog() });
  }

  venues(): Observable<{ venueId: number; venueName: string }[]> {
    return this.http.get<{ venueId: number; venueName: string }[]>(`${this.api}/Venues`);
  }
}
