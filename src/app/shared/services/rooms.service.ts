import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface RoomRow {
  venueId: number;
  name: string;
  isActive: boolean;
  bufferBefore: number;
  bufferAfter: number;
  partIds: number[];
}

export interface RoomsView {
  venues: RoomRow[];
  slotsInOrder: string[];
}

export interface RoomsResult {
  ok: boolean;
  problems: string[];
  problemCount: number;
  /** Clashes that were there before this change: a warning, they do not stop it (ROOM-03). */
  older: string[];
  olderCount: number;
}

/** Which venues are made of which, and the setup and clearing-up time each one holds around an event. */
@Injectable({ providedIn: 'root' })
export class RoomsService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Rooms`;

  get(): Observable<RoomsView> {
    return this.http.get<RoomsView>(this.api);
  }

  conflicts(): Observable<string[]> {
    return this.http.get<string[]>(`${this.api}/conflicts`);
  }

  // The 409 carries the list of clashes, which the screen shows itself.
  save(venueId: number, body: { bufferBefore: number; bufferAfter: number; partIds: number[]; checkOnly?: boolean }): Observable<RoomsResult> {
    return this.http.post<RoomsResult>(`${this.api}/venue/${venueId}`, body, { context: skipGlobalErrorDialog() });
  }
}
