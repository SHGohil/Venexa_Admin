import { Injectable } from "@angular/core";
import { ActivatedRouteSnapshot, RouterStateSnapshot, Router, UrlTree } from "@angular/router";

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
  constructor(public router: Router) {}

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

  /**
   * localStorage can hold anything - a half-written value, or "undefined" from an
   * older build - so a parse failure is treated as signed out rather than thrown.
   */
  private readUser(): any | null {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }

    const raw = localStorage.getItem("user");
    if (!raw) {
      return null;
    }

    try {
      const user = JSON.parse(raw);
      // A refresh token saved by an older build: it belongs in the HttpOnly cookie only.
      if (user && user.refreshToken) {
        delete user.refreshToken;
        localStorage.setItem("user", JSON.stringify(user));
      }
      return user;
    } catch {
      localStorage.removeItem("user");
      return null;
    }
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
