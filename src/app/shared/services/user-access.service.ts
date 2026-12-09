import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PermissionGrant, PermissionInfo } from './roles.service';

/** 'none' on an override means "taken away from this user". */
export interface UserOverride {
  key: string;
  scope: 'all' | 'own' | 'none';
}

export interface UserAccessDetail {
  userId: number;
  userName: string | null;
  roleName: string | null;
  roleIsSystem: boolean;
  rolePermissions: PermissionGrant[];
  overrides: UserOverride[];
  catalog: PermissionInfo[];
}

/** A user's exceptions to their role: the API behind the "Access" dialog on the Users screen. */
@Injectable({ providedIn: 'root' })
export class UserAccessService {
  private http = inject(HttpClient);


  get(userId: number): Observable<UserAccessDetail> {
    return this.http.get<UserAccessDetail>(`${environment.backendAPIURL}/Users/${userId}/permissions`);
  }

  save(userId: number, overrides: UserOverride[]): Observable<void> {
    return this.http.put<void>(`${environment.backendAPIURL}/Users/${userId}/permissions`, overrides);
  }
}
