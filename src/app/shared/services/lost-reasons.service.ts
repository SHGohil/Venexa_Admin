import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LostReason {
  lostReasonId: number;
  name: string;
}

/** Why enquiries are lost (price, date not available, chose another venue...). */
@Injectable({ providedIn: 'root' })
export class LostReasonsService {
  private http = inject(HttpClient);


  list(): Observable<LostReason[]> {
    return this.http.get<LostReason[]>(`${environment.backendAPIURL}/LostReasons`);
  }
}
