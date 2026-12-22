import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** What to move the booking to (backlog T36). Empty halls or slots keep the current ones; no end date keeps its length. */
export interface PostponeRequest {
  newDate: string;
  newEndDate?: string | null;
  venueIds?: string | null;
  eventTimeIds?: string | null;
  movePlan: boolean;
  moveTasks: boolean;
  notifyCustomer: boolean;
  reason?: string | null;
  rowVersion?: string | null;
}

export interface PostponeHold { eventsId: number; guestName: string | null; personName: string | null; eventDate: string | null; holdExpiresAt: string | null; }
export interface PostponePrice { item: string; onOldDate: number; onNewDate: number; newRule: string | null; }
export interface PostponeInstalment { paymentInstalmentId: number; label: string; amount: number; dueDate: string; newDueDate: string; state: string; }

/** What the move would do; nothing is changed by asking. */
export interface PostponePlan {
  eventsId: number;
  guestName: string | null;
  status: number | null;
  oldDate: string | null;
  oldEndDate: string | null;
  newDate: string;
  newEndDate: string;
  daysMoved: number;
  venueIds: string;
  eventTimeIds: string;
  venues: string[];
  slots: string[];
  spacesChanged: boolean;
  refusal: string | null;
  clash: string | null;
  holds: PostponeHold[];
  prices: PostponePrice[];
  quoteNote: string | null;
  instalments: PostponeInstalment[];
  tasksMoved: number;
  runOfShowMoved: number;
  functionSheetNote: string | null;
  agreementNote: string | null;
  invoiceNote: string | null;
  canNotify: boolean;
  notifyNote: string;
  canMove: boolean;
}

export interface PostponeDone { newDate: string; newEndDate: string; instalmentsMoved: number; tasksMoved: number; runOfShowMoved: number; customerTold: boolean; }

/** The answer (202) when the caller's edits wait for approval: the move was filed as a request and the booking is unchanged (GAP-03). */
export interface MoveRequested { pendingApproval: true; message: string; }

/** Whether a move answer is a request sent for approval rather than a move made. */
export const moveWasRequested = (answer: PostponeDone | MoveRequested | null): answer is MoveRequested =>
  !!answer && (answer as MoveRequested).pendingApproval === true;

/**
 * Moving a booking to another date: `Events/{id}/postpone`. Errors are shown in the dialog, not the global pop-up. The API decides by
 * the caller's edit rule whether `move` moves the booking (200) or files the move for approval (202, `MoveRequested`).
 */
@Injectable({ providedIn: 'root' })
export class PostponeService {
  private http = inject(HttpClient);
  private base = environment.backendAPIURL + '/Events';

  preview(eventId: number, body: PostponeRequest): Observable<PostponePlan> {
    return this.http.post<PostponePlan>(`${this.base}/${eventId}/postpone/preview`, body, { context: skipGlobalErrorDialog() });
  }

  move(eventId: number, body: PostponeRequest): Observable<PostponeDone | MoveRequested> {
    return this.http.post<PostponeDone | MoveRequested>(`${this.base}/${eventId}/postpone`, body, { context: skipGlobalErrorDialog() });
  }
}
