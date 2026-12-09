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

  /** The whole list of modules switched off; takes effect on everyone's next request. */
  saveModules(off: string[]): Observable<void> {
    return this.http.post<void>(`${this.api}/modules`, { off }, { context: skipGlobalErrorDialog() });
  }
}
