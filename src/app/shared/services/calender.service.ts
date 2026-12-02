import { readAuthToken } from './auth-token';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
@Injectable({
  providedIn: 'root'
})
export class CalenderService {
  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  constructor(public http : HttpClient) 
  {  } 
  updateEvent(payload){
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    var url = environment.backendAPIURL+`/Events/${payload.eventsId}`

    return this.http.post(url, payload, { headers, responseType: 'json', context: skipGlobalErrorDialog() });
  } 
  calenderdates(id) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
   
    var url = environment.backendAPIURL+`/Calenderview/${id}`

    return this.http.get(url, { headers, responseType: 'json' });
 } 
 onecalenderdates(id,month) {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
   
    var url = environment.backendAPIURL+`/Calenderview/${id}/${month}`

    return this.http.get(url, { headers, responseType: 'json' });
 } 
 authenticateEvent(payload){
    
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
  var url = environment.backendAPIURL+`/EventChangeRequests`

  // The booking edit dialog shows the API's reason itself; the global pop-up would show it a second time.
  return this.http.post(url,payload, { headers, responseType: 'json', context: skipGlobalErrorDialog() });
}
  specialdates() {
    
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    var url = environment.backendAPIURL+`/SpecialDates`

    return this.http.get(url, { headers, responseType: 'json' });
 }


 currentdateevents(date){
  const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    var url = environment.backendAPIURL+`/Eventdetailsforcalender/0?date=${date}`

    return this.http.get(url, { headers, responseType: 'json' });
 } 

}
