import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface CustomerRow {
  customerId: number;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  eventCount: number;
  lastEventDate: string | null;
}

export interface CustomerEvent {
  eventsId: number;
  eventDate: string | null;
  /** The last day of a booking of several days; null for one day. */
  eventEndDate: string | null;
  eventStatusId: number | null;
  eventStatusName: string | null;
  guestCount: number | null;
  budget: number | null;
  venues: string;
}

export interface CustomerDetail {
  customerId: number;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  notes: string | null;
  createdDate: string | null;
  events: CustomerEvent[];
  messageOptIn: boolean;
  /** Set once the customer's details have been removed (DPDP); the record can no longer be edited. */
  anonymisedAt: string | null;
}

export interface CustomerWrite {
  name: string;
  phone?: string | null;
  email?: string | null;
  company?: string | null;
  notes?: string | null;
  /** Leave out on an edit to keep the current choice. */
  messageOptIn?: boolean;
}

/** An open or upcoming booking of the customer whose phone number is not the customer's (GAP-06). */
export interface BookingPhoneRow {
  eventsId: number;
  eventDate: string | null;
  eventEndDate: string | null;
  eventStatusId: number | null;
  eventStatusName: string | null;
  venues: string;
  /** The number on the booking, as it was typed. */
  phone: string | null;
}

export interface BookingPhones {
  customerPhone: string | null;
  bookings: BookingPhoneRow[];
  /** Whether this person may copy the number onto them here (their booking edits apply directly); otherwise `problem` says why not. */
  canUpdate: boolean;
  problem: string | null;
}

/** Customers: the people and companies that book events. */
@Injectable({ providedIn: 'root' })
export class CustomersService {
  private http = inject(HttpClient);

  private readonly base = `${environment.backendAPIURL}/Customers`;

  /** One page of customers, newest first, with the total from the API's X-Total-Count header. */
  list(search: string, page: number, pageSize = 50): Observable<{ items: CustomerRow[]; total: number }> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<CustomerRow[]>(this.base, { params, observe: 'response' }).pipe(
      map(res => ({ items: res.body ?? [], total: Number(res.headers.get('X-Total-Count') ?? 0) }))
    );
  }

  /** The customer with this phone number, or null when there is none (or the number is not usable). */
  byPhone(phone: string): Observable<CustomerRow | null> {
    return this.http
      .get<CustomerRow>(`${this.base}/by-phone/${encodeURIComponent(phone)}`, { context: skipGlobalErrorDialog() })
      .pipe(catchError(() => of(null)));
  }

  get(id: number): Observable<CustomerDetail> {
    return this.http.get<CustomerDetail>(`${this.base}/${id}`);
  }

  create(customer: CustomerWrite): Observable<CustomerDetail> {
    return this.http.post<CustomerDetail>(this.base, customer);
  }

  update(id: number, customer: CustomerWrite): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}`, customer);
  }

  /** The customer's open and upcoming bookings that still carry another phone number (only those this person may see). */
  bookingPhones(id: number): Observable<BookingPhones> {
    return this.http.get<BookingPhones>(`${this.base}/${id}/booking-phones`, { context: skipGlobalErrorDialog() });
  }

  /** Copies the customer's number onto the chosen bookings; the API changes only those it still lists. Refusals are shown beside the list. */
  updateBookingPhones(id: number, eventsIds: number[]): Observable<{ updated: number }> {
    return this.http.post<{ updated: number }>(`${this.base}/${id}/booking-phones`, { eventsIds }, { context: skipGlobalErrorDialog() });
  }
}
