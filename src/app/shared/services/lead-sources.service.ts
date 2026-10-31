import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LeadSource {
  leadSourceId: number;
  name: string;
}

/** Where enquiries come from (walk-in, phone, website, Justdial...). */
@Injectable({ providedIn: 'root' })
export class LeadSourcesService {
  constructor(private http: HttpClient) {}

  list(): Observable<LeadSource[]> {
    return this.http.get<LeadSource[]>(`${environment.backendAPIURL}/LeadSources`);
  }
}
