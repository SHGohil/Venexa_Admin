import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** What the system does about an enquiry so it is not forgotten (backlog T35). */
export interface AutomationSettings {
  autoFirstFollowUp: boolean;
  /** 0 is off. */
  untouchedAlertHours: number;
  /** 0 is off. */
  quoteExpiryReminderDays: number;
  holdExpiryReminder: boolean;
  /** Whether WhatsApp messages can go out at all (Messages settings). */
  messagesEnabled: boolean;
}

@Injectable({ providedIn: 'root' })
export class AutomationsService {
  private http = inject(HttpClient);
  private base = environment.backendAPIURL + '/Settings/automations';

  settings(quiet = false): Observable<AutomationSettings> {
    return this.http.get<AutomationSettings>(this.base, quiet ? { context: skipGlobalErrorDialog() } : {});
  }

  save(body: Partial<Omit<AutomationSettings, 'messagesEnabled'>>): Observable<void> {
    return this.http.post<void>(this.base, body, { context: skipGlobalErrorDialog() });
  }
}
