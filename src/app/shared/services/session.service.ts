import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { PermissionService } from './permission.service';

/**
 * localStorage keys that belong to the signed-in person and must go when they sign out: the saved login (with the access
 * token) and the cached permissions. Everything else in storage is a preference of the browser's user (theme, rows per page,
 * calendar view, dashboard period, skin) and stays, so the next person on the same PC is not handed the last one's access
 * and nobody loses their settings by signing out.
 */
export const SESSION_KEYS: readonly string[] = ['user', 'permissions'];

export interface SignOutOptions {
  /** Retire the refresh token on the server too (the deliberate Sign out). Not when the session has already ended there. */
  retireOnServer?: boolean;
  /** Where to come back to after signing in again (an expired session); ignored unless it is an address inside the app. */
  returnUrl?: string | null;
}

/** Ends the session the same way everywhere: the Sign out menu item, a session that could not be renewed, a changed password. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly http = inject(HttpClient);

  /**
   * Resolves true once the sign-in page is shown. The deliberate Sign out goes to the sign-in page first and ends the session only
   * when it got there: a screen with unsaved changes asks first, and "Stay" now keeps the person signed in on that screen. The
   * session used to be cleared before asking, so Stay left a screen whose every call failed (review N-UI-8, 13 Dec 2026). A
   * session that has already ended (renewal failed, password changed) is cleared at once, as before.
   */
  async signOut(options: SignOutOptions = {}): Promise<boolean> {
    if (options.retireOnServer) {
      const left = await this.router.navigate(['/auth/login']);
      if (!left) { return false; }   // the person chose to stay
      // Sent before the saved login is removed, so the interceptor still attaches the token; the browser sends the HttpOnly
      // refresh cookie and the API retires it. The person is signed out here whatever the answer.
      this.http.post(`${environment.backendAPIURL}/Login/logout`, {}, { withCredentials: true }).subscribe({ error: () => {} });
      this.clearSession();
      return true;
    }

    this.clearSession();
    const returnUrl = SessionService.comingBackTo(options.returnUrl);
    return returnUrl
      ? this.router.navigate(['/auth/login'], { queryParams: { returnUrl } })
      : this.router.navigate(['/auth/login']);
  }

  private clearSession(): void {
    for (const key of SESSION_KEYS) {
      try { localStorage.removeItem(key); } catch { /* storage unavailable: nothing to remove */ }
    }
    this.permissions.clear();   // the copy in memory too, so the menu empties at once
  }

  /**
   * Where to come back to. When the session ends again while the sign-in page is already showing (a late call's 401), the
   * address it was already carrying is kept rather than lost.
   */
  private static comingBackTo(url: string | null | undefined): string | null {
    if (typeof url === 'string' && /^\/auth(\/|$|\?)/i.test(url)) {
      const q = url.indexOf('?');
      return q < 0 ? null : safeReturnUrl(new URLSearchParams(url.slice(q + 1)).get('returnUrl'));
    }
    return safeReturnUrl(url);
  }
}

/**
 * The address to go to after signing in, or null when there is none worth using. Only an address inside this app is accepted
 * (it starts with one `/`), so a crafted link such as `#/auth/login?returnUrl=https://elsewhere` or `//elsewhere` cannot send a
 * person off the site after they type their password. The sign-in page itself is refused too, so it never loops.
 */
export function safeReturnUrl(value: unknown): string | null {
  if (typeof value !== 'string') { return null; }
  const url = value.trim();
  if (!url.startsWith('/') || url.startsWith('//')) { return null; }   // relative, protocol-relative
  if (url === '/') { return null; }                                     // nothing to come back to: the home screen decides
  // A backslash (`/\host` is read as `//host` by browsers) or a control character.
  if ([...url].some(c => c === '\\' || c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) { return null; }
  if (/^\/auth(\/|$|\?|#)/i.test(url)) { return null; }
  return url;
}
