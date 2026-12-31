import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { answerWithin } from '../utils/answer-within';
import { readAuthToken } from './auth-token';

export type AccessScope = 'all' | 'own';

interface MeResponse {
  userId: number;
  userName: string;
  roleId: number;
  roleName: string;
  permissions: { key: string; scope: AccessScope }[];
}

/**
 * What the signed-in user may do, as decided by the API.
 *
 * The menu, route guards and buttons all read this instead of checking a role id, so the screens
 * shown always match what the API will actually allow, and a role built on the Roles screen works
 * everywhere with no frontend change. It is only a convenience for the UI: the API enforces every
 * permission itself, so hiding a button here is never the protection.
 *
 * Loaded once at startup (see AppModule) from GET /api/me. A copy is kept in localStorage so the
 * menu can draw straight away on the next visit; it is replaced as soon as the API answers.
 */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private http = inject(HttpClient);

  private static readonly CacheKey = 'permissions';

  private grants = new Map<string, AccessScope>();
  private role = '';
  private uid: number | null = null;

  /** Emits each time the permissions change (after load or clear), so menus can rebuild. */
  readonly changes$ = new BehaviorSubject<number>(0);

  // Review UI-12 (10 Dec 2026): the permissions were read once at sign-in and kept for the whole session, so a role changed by an
  // admin (a right added or taken away) showed only after signing out. They are now read again when the tab comes back into view,
  // every few minutes while it is open, and after the API refuses a request as not allowed (the auth interceptor).
  static readonly RefreshEvery = 5 * 60_000;
  static readonly RefreshOnReturnAfter = 60_000;
  private lastLoaded = 0;
  private loading: Promise<void> | null = null;
  /** Why the last read failed, for the page that has to say so (`apiErrorText`); null once a read worked. */
  loadError: unknown = null;

  constructor() {
    this.restoreFromCache();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { void this.refreshIfOlderThan(PermissionService.RefreshOnReturnAfter); }
      });
      setInterval(() => {
        if (document.visibilityState === 'visible') { void this.refreshIfOlderThan(PermissionService.RefreshEvery); }
      }, PermissionService.RefreshEvery);
    }
  }

  /** Reads the permissions again when the copy in use is older than `maxAgeMs`; one read at a time. */
  refreshIfOlderThan(maxAgeMs: number): Promise<void> {
    if (!readAuthToken() || Date.now() - this.lastLoaded < maxAgeMs) {
      return Promise.resolve();
    }
    return this.load();
  }

  get roleName(): string {
    return this.role;
  }

  has(permission: string): boolean {
    return this.grants.has(permission);
  }

  /** 'all', 'own', or null when the permission is not granted. */
  scope(permission: string): AccessScope | null {
    return this.grants.get(permission) ?? null;
  }

  /**
   * Where to send someone who has landed somewhere they may not be: the dashboard when their role
   * allows it, otherwise the first screen it does allow. The password page needs no permission, so a
   * role with nothing ticked still lands somewhere that works instead of looping.
   *
   * While it is not known what they may do (it could not be loaded, and there is no copy from before) that is the sign-in page,
   * which says so and tries again. It was the password page, with an empty menu and no word why (LOGIN-01, 31 Dec 2026).
   */
  homePath(): string {
    if (this.uid === null) { return '/auth/login'; }
    // A screen that needs several permissions names them all: the guard sends anyone without them here, so pointing back at it
    // would loop (CON-4, CON-5).
    const order: [string | string[], string][] = [
      ['dashboard.view', '/dashboard'],
      ['events.view', '/confirmed-events'],
      ['reports.view', '/todays-events'],
      ['calendar.view', '/calendar'],
      ['quotes.view', '/quotes'],
      ['invoices.view', '/invoices'],
      ['payments.view', '/payments'],
      ['messages.view', '/messages'],
      ['functionsheets.view', '/function-sheets'],
      ['followups.view', '/follow-ups'],
      ['customers.view', '/customers'],
      [['reports.view', 'events.view'], '/daily-report'],
      ['events.create', '/daily-query'],
      ['users.view', '/settings/users'],
      ['roles.manage', '/settings/roles'],
      ['changerequests.view', '/settings/approvals'],
      [['specialdates.view', 'calendar.view'], '/settings/specials'],
      ['audit.view', '/settings/audit'],
      ['notifications.view', '/notification'],
    ];
    return order.find(([needed]) => (Array.isArray(needed) ? needed : [needed]).every(p => this.has(p)))?.[1] ?? '/resetpassword';
  }

  /** The signed-in user's id, from GET /api/me; null before it is known. */
  get userId(): number | null {
    return this.uid;
  }

  /**
   * The user may open this booking: they see every booking, or it is theirs and they see their own. The same rule as the API's
   * EventVisibility, which answers "not found" for any other booking. The calendar shows every booking to everyone (to see what is
   * free), so it asks this before offering to change one.
   */
  canSeeEvent(ownerUserId: number | null | undefined): boolean {
    const scope = this.scope('events.view');
    return scope === 'all' || (scope === 'own' && ownerUserId != null && ownerUserId === this.uid);
  }

  /** True when the user may edit events at all, directly or by sending a change request for approval. */
  get canEditEvents(): boolean {
    return this.has('events.edit.direct') || this.has('events.edit.request');
  }

  /** Asks the API who the user is and what they may do. Never throws: on failure the cached copy stays, and `loadError` says why. */
  load(): Promise<void> {
    if (!readAuthToken()) {
      this.clear();
      return Promise.resolve();
    }
    this.loading ??= this.fetch().finally(() => { this.loading = null; });
    return this.loading;
  }

  private async fetch(): Promise<void> {
    try {
      const me = await firstValueFrom(
        // the app waits for this before it draws anything, so not for good (LOGIN-02)
        this.http.get<MeResponse>(`${environment.backendAPIURL}/me`, { context: skipGlobalErrorDialog() }).pipe(answerWithin())
      );
      this.apply(me);
      this.loadError = null;
      this.lastLoaded = Date.now();
      localStorage.setItem(PermissionService.CacheKey, JSON.stringify(me));
    } catch (e) {
      // A 401 is handled by the auth interceptor (it signs out). Any other failure, such as the
      // server being unreachable, keeps whatever was cached so the user is not locked out of the UI.
      this.loadError = e;
    }
  }

  /** Forgets the permissions. Called on sign-out. */
  clear(): void {
    this.lastLoaded = 0;
    this.loadError = null;
    this.grants = new Map();
    this.role = '';
    this.uid = null;
    try {
      localStorage.removeItem(PermissionService.CacheKey);
    } catch {
      // storage unavailable: nothing to clear
    }
    this.changes$.next(this.changes$.value + 1);
  }

  private restoreFromCache(): void {
    try {
      const raw = localStorage.getItem(PermissionService.CacheKey);
      if (raw && readAuthToken()) {
        this.apply(JSON.parse(raw) as MeResponse);
      }
    } catch {
      // an unreadable cache is the same as no cache
    }
  }

  private apply(me: MeResponse): void {
    this.grants = new Map((me.permissions ?? []).map(p => [p.key, p.scope]));
    this.role = me.roleName ?? '';
    this.uid = me.userId ?? null;
    this.changes$.next(this.changes$.value + 1);
  }
}
