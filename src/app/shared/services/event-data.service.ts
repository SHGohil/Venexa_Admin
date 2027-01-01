import { readAuthToken } from './auth-token';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { BehaviorSubject, Observable } from 'rxjs';

/** A slot that is booked at this hall on these days (yyyy-mm-dd). */
export interface BookedSlot { venueId: number; eventTimeId: number; days: string[]; }

@Injectable({
  providedIn: 'root'
})
export class EventDataService {
  http = inject(HttpClient);

  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  private eventDataSource = new BehaviorSubject<any>(null);
  currentEventData = this.eventDataSource.asObservable();


 changeEventData(data: any) {
    this.eventDataSource.next(data);
 }
  getvenue() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/Venues`

    return this.http.get(url, { headers, responseType: 'json' });
 }
  getTime(dates:any,venues:any) {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventTimes`

    return this.http.get(url, { headers, responseType: 'json' });
 }
  /** What is booked from the first to the last day (both counted), at every hall; what is not named is free on all of them (ENQ-02). */
  bookedSlots(first: string, last: string): Observable<BookedSlot[]> {
    return this.http.get<BookedSlot[]>(`${environment.backendAPIURL}/EventTimes/booked`, { params: { first, last } });
  }
  gettype() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventTypes`

    return this.http.get(url, { headers, responseType: 'json' });
 }
  
 getStatus() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventStatus`

    return this.http.get(url, { headers, responseType: 'json' });
 }
 getfoodtypes() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventFoodtypes`

    return this.http.get(url, { headers, responseType: 'json' });
  }
  postevents(data){
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/Events`

    return this.http.post(url, data,{ headers, responseType: 'json' });

}

geteventtype() {
    
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  const date = new Date().toISOString().split('.')[0];
  const url = environment.backendAPIURL+`/EventTimes`

  return this.http.get(url, { headers, responseType: 'json' });
}
}