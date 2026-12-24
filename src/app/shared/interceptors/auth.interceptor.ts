import { Injectable, Injector, inject } from '@angular/core';
import { type HttpEvent, HttpBackend, HttpClient, HttpHandler, type HttpInterceptor, HttpRequest, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { EMPTY, Observable, defer, firstValueFrom, from, throwError } from 'rxjs';
import { catchError, finalize, shareReplay, switchMap } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { readAuthToken, saveRenewedToken, withRefreshLock } from '../services/auth-token';
import { SESSION_ENDED, SessionService, isSignInPage } from '../services/session.service';
import { SKIP_GLOBAL_ERROR } from './http-error.context';
import { PermissionService } from '../services/permission.service';
import { apiErrorText } from '../utils/api-error';
import { faultReference, isHandled, isServerWide, pageSaidSince } from '../utils/page-error';

/**
 * Attaches the bearer token to every call to our own API, renews the session on
 * a 401 (signing the user out if it cannot), and surfaces any other failure to the user.
 *
 * Every service used to build the Authorization header by hand, which is how
 * notification.service came to send "Bearer undefined" and 401 on every poll
 * without anyone noticing: one missed header is silent.
 *
 * The error handling exists for the same reason. Of 62 subscriptions in the
 * application code only 8 passed an error callback, so a failed request left
 * the user looking at an empty table or a spinner that never resolved, with
 * nothing logged. Handling it here covers every call rather than 62 call sites.
 * Callers that show their own message opt out with skipGlobalErrorDialog(); a page that could not load says why with pageError(),
 * which does the same.
 */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private router = inject(Router);

  // One renewal at a time: when several calls 401 together they all wait for the same
  // refresh, because a refresh token can be used only once.
  private refreshing$: Observable<string> | null = null;

  // Built on the raw backend so the renewal call does not pass back through this interceptor.
  private http: HttpClient;

  private readonly injector = inject(Injector);

  constructor() {
    const backend = inject(HttpBackend);

    this.http = new HttpClient(backend);
  }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const isOwnApi = req.url.startsWith(environment.backendAPIURL);
    const token = readAuthToken();

    // The public enquiry page and the customer portal are anonymous: a staff member who is signed in on the same browser must be
    // treated like any visitor there (their token is never needed, and the public CORS policy does not allow an Authorization header).
    const isAnonymousApi = [`${environment.backendAPIURL}/public/`, `${environment.backendAPIURL}/portal/`].some(p => req.url.startsWith(p));

    if (isOwnApi && !isAnonymousApi && token && !req.headers.has('Authorization')) {
      req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
    }

    const askedFrom = this.router.url;
    const isLoad = isOwnApi && req.method === 'GET';
    if (isLoad) { this.loads++; }

    return next.handle(req).pipe(
      catchError((error: HttpErrorResponse) => {
        if (isOwnApi && error.status === 401 && this.canRenew(req)) {
          const sentToken = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
          return this.renewToken(sentToken).pipe(
            catchError(() => this.sessionEnded(error, req, askedFrom)),
            switchMap(newToken =>
              next.handle(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } })).pipe(
                catchError((retryError: HttpErrorResponse) => {
                  if (retryError.status === 401) { return this.sessionEnded(retryError, req, askedFrom); }
                  this.failed(retryError, req);
                  return throwError(() => retryError);
                })
              )
            )
          );
        }

        if (isOwnApi) {
          // Refused as not allowed: the role may have changed since the permissions were read, so the menu and the buttons are
          // brought up to date (review UI-12). At most once every ten seconds, however many calls are refused together.
          if (error.status === 403) {
            void this.injector.get(PermissionService).refreshIfOlderThan(10_000);
          }
          this.failed(error, req);
        }

        return throwError(() => error);
      }),
      finalize(() => { if (isLoad) { this.loads--; } })
    );
  }

  /**
   * Sign-in and renewal calls themselves are never retried. Whether a refresh token exists cannot be
   * known here (it is an HttpOnly cookie), so renewal is simply tried: without one it fails (400) and
   * the user is sent to the sign-in page.
   */
  private canRenew(req: HttpRequest<unknown>): boolean {
    return !req.url.includes('/Login');
  }

  /**
   * Any failure of the renewal ends the session, not only a 401: without the cookie (expired after 14 days, or signed out in
   * another tab) the API answers 400, and a rate-limited or failed renewal leaves no way to carry on either.
   *
   * Tabs share the cookie, so the renewal holds a lock across tabs: the API forgives a second use of a just-rotated refresh token
   * only for a few seconds, and after that takes it as theft and ends every session. Inside the lock the stored token is read again; if another tab has already replaced the one that
   * was refused, that one is used and nothing is renewed.
   */
  private renewToken(rejectedToken: string): Observable<string> {
    if (!this.refreshing$) {
      this.refreshing$ = defer(() => withRefreshLock(() => this.refreshUnlessRenewed(rejectedToken))).pipe(
        finalize(() => (this.refreshing$ = null)),
        shareReplay(1)
      );
    }
    return this.refreshing$;
  }

  private async refreshUnlessRenewed(rejectedToken: string): Promise<string> {
    const stored = readAuthToken();
    if (stored && stored !== rejectedToken) {
      return stored;
    }
    // withCredentials sends the refresh-token cookie (and accepts the renewed one); the body is empty.
    const r = await firstValueFrom(
      this.http.post<{ token: string }>(`${environment.backendAPIURL}/Login/refresh`, {}, { withCredentials: true })
    );
    saveRenewedToken(r.token);
    return r.token;
  }

  /**
   * The session is over: the person goes to the sign-in page, which says so, and back to this page after they sign in again
   * (`SessionService.ended`, looked up here, not injected, because it uses HttpClient, which is built on the interceptors).
   *
   * The call then ends without an answer, however many were waiting: the page that made it is gone, and it used to blame the
   * details typed ("Please check the details and try again") on top of the sign-in page (UI-16). Only a page the person chose to
   * stay on, and the sign-in page itself, get their 401, with the reason as the API's text.
   */
  private sessionEnded(error: HttpErrorResponse, req: HttpRequest<unknown>, askedFrom: string): Observable<never> {
    const refused = () => throwError(() => new HttpErrorResponse({
      status: 401, statusText: error.statusText, url: error.url ?? undefined, headers: error.headers, error: SESSION_ENDED,
    }));
    if (isSignInPage(askedFrom)) { return refused(); }
    return from(this.injector.get(SessionService).ended({ background: req.method === 'GET' })).pipe(
      switchMap(left => (left ? EMPTY : refused()))
    );
  }

  /** Loads on their way to our API. */
  private loads = 0;

  private failed(error: HttpErrorResponse, req: HttpRequest<unknown>): void {
    // A 401 that gets here is the sign-in's own (sessionEnded took the others): the sign-in card says it.
    if (error.status === 401 || req.context.get(SKIP_GLOBAL_ERROR)) { return; }
    if (req.method === 'GET') { this.reportLoad(error); } else { this.report(error); }
  }

  /**
   * A failed load waits a moment, so that the page can say it itself (`pageError`); the pop-up is for what no page says. When the
   * server is the trouble, one message is enough: a page's list, its filters and its counts fail together, so once the page has said
   * it, no pop-up follows for the rest. That is known when the page's loads have all answered (UI-18, 24 Dec 2026).
   */
  private reportLoad(error: HttpErrorResponse, failedAt = Date.now()): void {
    setTimeout(() => {
      if (isHandled(error)) { return; }
      if (isServerWide(error)) {
        if (pageSaidSince(failedAt - 1500)) { return; }
        if (this.loads > 0 && Date.now() - failedAt < 5000) { this.reportLoad(error, failedAt); return; }
      }
      this.report(error);
    }, 250);
  }

  private report(error: HttpErrorResponse): void {
    Swal.fire({
      icon: 'error',
      titleText: this.titleFor(error),
      text: this.messageFor(error),
      footer: faultReference(error) ?? undefined,
    });
  }

  private titleFor(error: HttpErrorResponse): string {
    if (error.status === 0) return 'Cannot reach the server';
    if (error.status === 403) return 'Not allowed';
    if (error.status === 404) return 'Not found';
    if (error.status === 409) return 'Could not do that';
    if (error.status >= 500) return 'Server error';
    return 'Something went wrong';
  }

  /** The API's own words, else the technical reason: the same as beside a form (`apiErrorText`). */
  private messageFor(error: HttpErrorResponse): string {
    const title = (error.error as { title?: unknown } | null)?.title;
    return apiErrorText(error, typeof title === 'string' && title ? title : 'Please try again. If it keeps happening, contact support.');
  }
}
