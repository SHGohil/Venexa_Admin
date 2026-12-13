import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** One extra text field a master list carries besides its name. */
export interface MasterField {
  key: string;
  label: string;
  placeholder?: string;
}

/** Describes one editable reference list: where it lives on the API and what its columns are called. */
export interface MasterList {
  key: string;
  label: string;
  singular: string;
  endpoint: string;
  idField: string;
  nameField: string;
  fields: MasterField[];
  /** Food types use PUT and DELETE; the rest use POST {id} and POST {id}/delete. */
  restVerbs?: boolean;
  hint: string;
  /**
   * The permissions the API asks for this list, when they are not the master-data ones (lookups.view to read, lookups.manage to
   * change). The Dishes tab was offered under lookups.manage while its API wants the function-sheet permissions (review CON-3).
   */
  viewPermission?: string;
  managePermission?: string;
}

export const MASTER_LISTS: MasterList[] = [
  {
    key: 'venues', label: 'Venues', singular: 'venue', endpoint: 'Venues', idField: 'venueId', nameField: 'venueName',
    fields: [{ key: 'description', label: 'Description', placeholder: 'Capacity, floor, features…' }],
    hint: 'Halls and spaces that can be booked. A retired venue disappears from the calendar and from new bookings.',
  },
  {
    key: 'times', label: 'Time slots', singular: 'time slot', endpoint: 'EventTimes', idField: 'eventTimeId', nameField: 'eventTimeName',
    fields: [
      { key: 'startTime', label: 'Starts', placeholder: '09:00 AM' },
      { key: 'endTime', label: 'Ends', placeholder: '02:00 PM' },
      { key: 'eventTimeDescription', label: 'Description' },
    ],
    hint: 'Parts of the day a venue can be booked for (breakfast, lunch, dinner…).',
  },
  {
    key: 'food', label: 'Food types (packages)', singular: 'food type', endpoint: 'EventFoodtypes', idField: 'eventFoodtypeId', nameField: 'eventFoodtypeName',
    fields: [], restVerbs: true,
    // The two hints were the wrong way round to how the API uses the lists: event types are the menu choice the website form
    // offers customers, food types the packages (review A2, 13 Dec 2026). The data import's Menu and Package columns agree.
    hint: 'The packages you sell with a booking (silver, gold, buffet…). A booking needs one to be confirmed. The Package column of a bookings import.',
  },
  {
    key: 'types', label: 'Event types (menus)', singular: 'event type', endpoint: 'EventTypes', idField: 'eventTypeId', nameField: 'eventTypeName',
    fields: [{ key: 'description', label: 'Description' }],
    hint: 'The menu choice of a booking (Veg, Non-veg, Jain…). The website enquiry form offers these to customers as their menu preference; one named "Set up day" is kept for your own planning. The Menu column of a bookings import.',
  },
  {
    key: 'modes', label: 'Payment modes', singular: 'payment mode', endpoint: 'PaymentModes', idField: 'paymentModeId', nameField: 'name',
    fields: [], hint: 'How money can be received (cash, UPI, bank transfer, cheque, card…). Offered when recording a payment.',
  },
  {
    key: 'dishes', label: 'Dishes', singular: 'dish', endpoint: 'MenuItems', idField: 'menuItemId', nameField: 'name',
    viewPermission: 'functionsheets.view', managePermission: 'functionsheets.manage',
    fields: [{ key: 'category', label: 'Course', placeholder: 'Starter, Main course, Dessert' }],
    hint: 'Dishes and packages to pick from when writing a function sheet. Sheets keep the dish name, so changing this list never alters one.',
  },
  {
    key: 'sources', label: 'Lead sources', singular: 'lead source', endpoint: 'LeadSources', idField: 'leadSourceId', nameField: 'name',
    fields: [], hint: 'Where enquiries come from. Used for the source report.',
  },
  {
    key: 'reasons', label: 'Lost reasons', singular: 'lost reason', endpoint: 'LostReasons', idField: 'lostReasonId', nameField: 'name',
    fields: [], hint: 'Why an enquiry was lost. Asked whenever someone marks an enquiry Lost.',
  },
];

/** Reads and writes the reference lists. The full list (including retired entries) is requested with `all=true`. */
@Injectable({ providedIn: 'root' })
export class MasterDataService {
  private http = inject(HttpClient);


  private url(list: MasterList, suffix = ''): string {
    return `${environment.backendAPIURL}/${list.endpoint}${suffix}`;
  }

  list(list: MasterList): Observable<any[]> {
    return this.http.get<any[]>(this.url(list, '?all=true'));
  }

  create(list: MasterList, body: any): Observable<any> {
    return this.http.post(this.url(list), body, { context: skipGlobalErrorDialog() });
  }

  update(list: MasterList, id: number, body: any): Observable<any> {
    const context = skipGlobalErrorDialog();
    return list.restVerbs ? this.http.put(this.url(list, `/${id}`), body, { context }) : this.http.post(this.url(list, `/${id}`), body, { context });
  }

  remove(list: MasterList, id: number): Observable<any> {
    const context = skipGlobalErrorDialog();
    return list.restVerbs ? this.http.delete(this.url(list, `/${id}`), { context }) : this.http.post(this.url(list, `/${id}/delete`), {}, { context });
  }
}
