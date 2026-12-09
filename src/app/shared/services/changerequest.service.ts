import { readAuthToken } from './auth-token';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ChangerequestService {

  /** Read per request - see auth-token.ts for why this is not cached. */
  get token(): string { return readAuthToken(); }

  constructor(public http : HttpClient) 
  {  }


  getchangerequest(){
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventChangeRequests?status=pending`

    return this.http.get(url, { headers, responseType: 'json' });
  }
  
  postChagereq(id,data){
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.token}`);
    const date = new Date().toISOString().split('.')[0];
    const url = environment.backendAPIURL+`/EventChangeRequests/${id}`

    return this.http.post(url, data, { headers, responseType: 'json', context: skipGlobalErrorDialog() });

  }
}
