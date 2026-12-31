import { Injectable, inject } from '@angular/core';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { readAuthToken } from './auth-token';
import { ModalService } from './modal.service';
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
}

/** What the sign-in page says when the session ended by itself. */
export const SESSION_ENDED = 'Your session has ended. Please sign in again.';

/** The sign-in page (and the password cards on it). */
export const isSignInPage = (url: string | null | undefined): boolean => /^\/auth(\/|$|\?|#)/i.test(url ?? '');

/** Ends the session the same way everywhere: the Sign out menu item, a session that could not be renewed, a changed password. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly http = inject(HttpClient);
  private readonly modal = inject(ModalService);
  private readonly location = inject(Location);

  /**
   * On the way to the sign-in page to end the session. The saved login is removed only after getting there (a page with unsaved text
   * may keep the person), so until then the sign-in page must not take them for someone who is signed in and stays so.
   */
  isLeaving = false;

  /** The way to the sign-in page after the session ended, shared by the calls that find it out together. */
  private leaving: Promise<boolean> | null = null;
  /** The page the person chose to stay on although the session had ended, and the refused login: background calls do not ask again. */
  private stayed: { url: string; token: string } | null = null;

  /**
   * Resolves true once the sign-in page is shown. The deliberate Sign out goes to the sign-in page first and ends the session only
   * when it got there: a screen with unsaved changes asks first, and "Stay" now keeps the person signed in on that screen. The
   * session used to be cleared before asking, so Stay left a screen whose every call failed (review N-UI-8, 13 Dec 2026). A
   * session that has already ended with a changed password is cleared at once; one that ended by itself goes through `ended()`.
   */
  async signOut(options: SignOutOptions = {}): Promise<boolean> {
    if (options.retireOnServer) {
      // The sign-in page could not be downloaded (`PageDownloadService` says so): the person had already chosen to leave, so the
      // session ends all the same. Reload then showed the sign-in page to someone who was still signed in (UI-17, 24 Dec 2026).
      // From the sign-in page itself (an account that did not load, LOGIN-01) there is nowhere to go.
      const left = isSignInPage(this.router.url) || await this.openSignInPage();
      if (!left) { return false; }   // the person chose to stay
      // Sent before the saved login is removed, so the interceptor still attaches the token; the browser sends the HttpOnly
      // refresh cookie and the API retires it. The person is signed out here whatever the answer.
      this.http.post(`${environment.backendAPIURL}/Login/logout`, {}, { withCredentials: true }).subscribe({ error: () => {} });
      this.clearSession();
      return true;
    }

    this.clearSession();
    return this.router.navigate(['/auth/login']);
  }

  /**
   * The session ended by itself: an API call was refused and the login could not be renewed (UI-16, 23 Dec 2026). Goes to the
   * sign-in page, which says so once, and closes what floats above the page: an open form used to stay there, over the sign-in page.
   *
   * A page with unsaved text asks first, so the saved login is cleared only after leaving: without the permissions the page took the
   * text for something the person may not edit, and dropped it without asking. Answers false when they stayed: after signing in
   * again in another tab, Save works there.
   *
   * `background` is a call the person did not make by saving (a poll): it does not repeat the question on the page they stayed on.
   */
  ended({ background = false } = {}): Promise<boolean> {
    // while the app is starting the router has no address yet, only the browser has
    const url = this.router.navigated ? this.router.url : this.location.path();
    if (isSignInPage(url)) {
      // The app was opened here with a saved login that no longer works: without it, this page is where to sign in (LOGIN-09).
      if (!this.router.navigated) { this.clearSession(); }
      return Promise.resolve(true);   // else a late answer to the page that was left
    }
    if (background && this.stayed?.url === url && this.stayed.token === readAuthToken()) { return Promise.resolve(false); }
    this.leaving ??= this.leaveEnded(url).finally(() => { this.leaving = null; });
    return this.leaving;
  }

  private async leaveEnded(url: string): Promise<boolean> {
    const typed = this.modal.hasUnsavedChanges();
    const returnUrl = safeReturnUrl(url);
    this.isLeaving = true;
    const left = await this.router.navigate(['/auth/login'], {
      queryParams: returnUrl ? { returnUrl } : {},
      state: { sessionEnded: typed ? `${SESSION_ENDED} What you typed in the open window was not saved.` : SESSION_ENDED },
    }).catch(() => false).finally(() => { this.isLeaving = false; });
    if (left === false) {
      this.stayed = { url, token: readAuthToken() };
      return false;
    }
    this.stayed = null;
    this.clearSession();
    this.modal.dismissAll();
    Swal.close();   // a question that was waiting for an answer
    return true;
  }

  private openSignInPage(): Promise<boolean> {
    this.isLeaving = true;
    return this.router.navigate(['/auth/login']).catch(() => true).finally(() => { this.isLeaving = false; });
  }

  private clearSession(): void {
    for (const key of SESSION_KEYS) {
      try { localStorage.removeItem(key); } catch { /* storage unavailable: nothing to remove */ }
    }
    this.permissions.clear();   // the copy in memory too, so the menu empties at once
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
