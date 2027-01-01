import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export interface OpsPerson { userId: number; name: string; }

export interface OpsHeader {
  eventsId: number;
  guestName: string | null;
  eventDate: string | null;
  eventEndDate: string | null;
  venues: string[];
  slots: string[];
  guestCount: number | null;
  eventType: string | null;
  status: string | null;
  salesPerson: string | null;
  confirmed: boolean;
}

export interface OpsRunItem {
  day: string; startTime: string; endTime: string | null; title: string; notes: string | null; ownerUserId: number | null; ownerName: string | null;
  /** G-20: ticked off on the day (kept when the list is saved again unchanged for this line). */
  runOfShowItemId?: number; done?: boolean; doneAt?: string | null; doneByName?: string | null;
}

export type TaskPriority = 'High' | 'Normal' | 'Low';
export interface OpsStaff { userId: number | null; name: string | null; roleLabel: string; shiftStart: string | null; shiftEnd: string | null; notes: string | null; }
export interface OpsLayout { style: string; tables: number; seatsPerTable: number; buffetStations: number; hasStage: boolean; hasDanceFloor: boolean; notes: string | null; }

export interface OpsTask {
  eventTaskId: number;
  eventsId: number;
  title: string;
  notes: string | null;
  assigneeUserId: number | null;
  assigneeName: string | null;
  dueDate: string;
  dueTime: string | null;
  done: boolean;
  doneAt: string | null;
  doneByName: string | null;
  overdue: boolean;
  guestName: string | null;
  eventDate: string | null;
  /** G-20: High first within a due day. */
  priority?: TaskPriority;
}

export interface OpsPack { event: OpsHeader; runOfShow: OpsRunItem[]; tasks: OpsTask[]; staff: OpsStaff[]; layout: OpsLayout | null;
  /** What each list held when it was read: sent back on a save, so a list someone else changed is not saved over (OPS-03). */
  runVersion?: string; staffVersion?: string; layoutVersion?: string;
}
export interface OpsDayEvent { event: OpsHeader; runOfShow: OpsRunItem[]; staff: OpsStaff[]; layout: OpsLayout | null; openTasks: number; }
export interface OpsDay { date: string; events: OpsDayEvent[]; tasks: OpsTask[]; }
export interface OpsTemplateItem { title: string; dueOffsetDays: number; }

export interface OpsTaskWrite { title: string; notes: string | null; assigneeUserId: number | null; dueDate: string; dueTime: string | null; priority?: TaskPriority; }

export const LAYOUT_STYLES = ['Banquet rounds', 'Theatre', 'Classroom', 'U-shape', 'Boardroom', 'Cocktail', 'Custom'];

/** The floor team's side of a booking: run of show, tasks, roster and layout, and the day view that gathers them. */
export interface OpsStaffClash {
  userId: number | null; name: string | null; roleLabel: string; shiftStart: string | null; shiftEnd: string | null;
  otherEventsId: number; otherGuest: string | null; otherEventDate: string; otherEventEndDate: string | null;
  otherRole: string; otherShiftStart: string | null; otherShiftEnd: string | null;
}

@Injectable({ providedIn: 'root' })
export class OperationsService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Operations`;

  // The screens show the API's own messages, so the global pop-up is skipped on writes.
  private readonly own = { context: skipGlobalErrorDialog() };

  people(): Observable<OpsPerson[]> { return this.http.get<OpsPerson[]>(`${this.api}/people`); }

  day(date: string, mine: boolean): Observable<OpsDay> {
    return this.http.get<OpsDay>(`${this.api}/day`, { params: { date, mine } });
  }

  pack(eventId: number): Observable<OpsPack> { return this.http.get<OpsPack>(`${this.api}/event/${eventId}`, this.own); }

  private openedAs(version?: string) { return { ...this.own, params: version ? { version } : undefined }; }

  saveRunOfShow(eventId: number, items: Partial<OpsRunItem>[], version?: string): Observable<OpsRunItem[]> {
    return this.http.put<OpsRunItem[]>(`${this.api}/event/${eventId}/run-of-show`, items, this.openedAs(version));
  }

  /** G-20: people on this roster who are also rostered on another booking at the same time (a warning only). */
  staffClashes(eventId: number): Observable<OpsStaffClash[]> {
    return this.http.get<OpsStaffClash[]>(`${this.api}/event/${eventId}/staff/clashes`, this.own);
  }

  saveStaff(eventId: number, people: Partial<OpsStaff>[], version?: string): Observable<OpsStaff[]> {
    return this.http.put<OpsStaff[]>(`${this.api}/event/${eventId}/staff`, people, this.openedAs(version));
  }

  saveLayout(eventId: number, layout: OpsLayout, version?: string): Observable<OpsLayout> {
    return this.http.put<OpsLayout>(`${this.api}/event/${eventId}/layout`, layout, this.openedAs(version));
  }

  addTask(eventId: number, task: OpsTaskWrite): Observable<OpsTask> { return this.http.post<OpsTask>(`${this.api}/event/${eventId}/tasks`, task, this.own); }
  editTask(taskId: number, task: OpsTaskWrite): Observable<OpsTask> { return this.http.post<OpsTask>(`${this.api}/tasks/${taskId}`, task, this.own); }
  /** G-20: tick a run-of-show line off (operations.tasks). */
  runDone(itemId: number, done: boolean): Observable<OpsRunItem> { return this.http.post<OpsRunItem>(`${this.api}/run-of-show/${itemId}/done`, { done }, this.own); }
  setDone(taskId: number, done: boolean): Observable<OpsTask> { return this.http.post<OpsTask>(`${this.api}/tasks/${taskId}/done`, { done }, this.own); }
  deleteTask(taskId: number): Observable<void> { return this.http.post<void>(`${this.api}/tasks/${taskId}/delete`, {}, this.own); }

  template(quiet = false): Observable<OpsTemplateItem[]> { return this.http.get<OpsTemplateItem[]>(`${this.api}/template`, quiet ? { context: skipGlobalErrorDialog() } : {}); }
  saveTemplate(items: OpsTemplateItem[]): Observable<OpsTemplateItem[]> { return this.http.put<OpsTemplateItem[]>(`${this.api}/template`, items, this.own); }
  applyTemplate(eventId: number): Observable<{ added: number; skipped: number }> {
    return this.http.post<{ added: number; skipped: number }>(`${this.api}/event/${eventId}/tasks/from-template`, {}, this.own);
  }
}
