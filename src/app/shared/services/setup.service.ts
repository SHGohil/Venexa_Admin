import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

/** One step of getting set up; done is worked out from the venue's data, never ticked by hand. */
export interface SetupStep { key: string; title: string; why: string; link: string; required: boolean; done: boolean; detail: string | null; }

export interface SetupChecklist { requiredDone: number; requiredTotal: number; steps: SetupStep[]; }

export interface ModuleState { key: string; name: string; description: string; on: boolean; }

/** Getting a new venue live without help (backlog T34): the setup checklist and the module switches. */
@Injectable({ providedIn: 'root' })
export class SetupService {
  private http = inject(HttpClient);

  private readonly api = `${environment.backendAPIURL}/Setup`;

  checklist(): Observable<SetupChecklist> {
    return this.http.get<SetupChecklist>(`${this.api}/checklist`, { context: skipGlobalErrorDialog() });
  }

  modules(): Observable<ModuleState[]> {
    return this.http.get<ModuleState[]>(`${this.api}/modules`);
  }

  /** Switches one part and leaves the others as they are now (SETUP-01); answers with all of them. Counts from everyone's next request. */
  switchModule(key: string, on: boolean): Observable<ModuleState[]> {
    return this.http.post<ModuleState[]>(`${this.api}/modules/${key}`, { on }, { context: skipGlobalErrorDialog() });
  }
}
