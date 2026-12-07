/**
 * Reads the bearer token from the stored login response.
 *
 * Services must call this per request rather than caching the token in their
 * constructor. `providedIn: 'root'` services are constructed on first injection,
 * which can happen before anyone has signed in - the old code did
 * `JSON.parse(localStorage.getItem('user')).token` in the constructor and threw
 * a TypeError, taking the whole screen down instead of redirecting to login.
 *
 * Reading per request also means the token is correct after a re-login without
 * a full page reload.
 */
export function readAuthToken(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return '';
  }

  const raw = localStorage.getItem('user');
  if (!raw) {
    return '';
  }

  try {
    return JSON.parse(raw)?.token ?? '';
  } catch {
    return '';
  }
}

/** The saved login response (`{ token, userdata }`), or null when nothing readable is stored. Never throws. */
export function readStoredUser(): any | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    return JSON.parse(localStorage.getItem('user') ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Stores a renewed access token in the saved login without disturbing the rest of it.
 *
 * The refresh token that renews it is an HttpOnly cookie the browser sends to /api/Login only: page
 * scripts cannot read it, so it is never kept here. A refresh token left by an older build is removed.
 */
export function saveRenewedToken(token: string): void {
  try {
    const user = JSON.parse(localStorage.getItem('user') ?? '{}');
    user.token = token;
    delete user.refreshToken;
    localStorage.setItem('user', JSON.stringify(user));
  } catch {
    // Unreadable saved login: the next request will 401 and sign the user out.
  }
}

/**
 * Runs a session renewal while holding a lock shared by every tab of this site, so two tabs never present the same refresh
 * token (the API takes a reused one as stolen and ends every session). Where the browser has no Web Locks (an older browser, or
 * a page not served over HTTPS or from localhost) the renewal simply runs, as it did before.
 */
export function withRefreshLock<T>(renew: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks?.request ? locks.request('venexa-refresh', () => renew()) : renew();
}
