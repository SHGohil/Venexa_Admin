import { Injectable, inject } from "@angular/core";
import { ActivatedRouteSnapshot, RouterStateSnapshot, Router, UrlTree } from "@angular/router";
import { browserStorage } from "../services/auth-token";

/**
 * Blocks routes for signed-out users.
 *
 * This previously returned `true` on every path, including the not-signed-in
 * branch. It navigated to the login page but still activated the guarded route,
 * so the protected component was constructed and fired its API calls anyway -
 * which then threw, because the data services read the token from localStorage.
 */
@Injectable({
  providedIn: "root",
})
export class AdminGuard {
  router = inject(Router);


  /** Whether a usable sign-in is stored: the same test the guard applies, for routes that only choose where to send someone. */
  static isSignedIn(): boolean {
    const user = readStoredUser();
    return !!user && !!user.token && !isMalformed(user.token);
  }

  canActivate(next: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    const user = this.readUser();

    // No stored user, an unparseable one, or one without a readable token: not signed in.
    // An expired access token is let through: the refresh token is an HttpOnly cookie this
    // code cannot see, so the first API call gets a 401, the interceptor tries to renew the
    // session, and sends the user to the sign-in page if that fails.
    if (!user || !user.token || isMalformed(user.token)) {
      if (user) {
        localStorage.removeItem("user");
      }
      // Returning a UrlTree both cancels this navigation and redirects, rather
      // than starting a second navigation that races the first.
      return this.router.createUrlTree(["/auth/login"], {
        queryParams: { returnUrl: state.url }
      });
    }

    return true;
  }

  /** The stored sign-in, or null (see readStoredUser). */
  private readUser(): any | null {
    return readStoredUser();
  }
}

/** True when the stored token is not a decodable JWT: a mangled value signs the user out rather than being trusted. */
function isMalformed(token: string): boolean {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return typeof JSON.parse(json).exp !== "number";
  } catch {
    return true;
  }
}

/**
 * localStorage can hold anything - a half-written value, or "undefined" from an
 * older build - so a parse failure is treated as signed out rather than thrown.
 */
function readStoredUser(): any | null {
  const storage = browserStorage();   // null where the browser refuses storage: signed out
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem("user");
    if (!raw) {
      return null;
    }
    const user = JSON.parse(raw);
    // A refresh token saved by an older build: it belongs in the HttpOnly cookie only.
    if (user && user.refreshToken) {
      delete user.refreshToken;
      storage.setItem("user", JSON.stringify(user));
    }
    return user;
  } catch {
    try { storage.removeItem("user"); } catch { /* storage unavailable */ }
    return null;
  }
}
