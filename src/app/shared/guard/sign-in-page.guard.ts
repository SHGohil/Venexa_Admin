import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { SessionService, safeReturnUrl } from '../services/session.service';
import { AdminGuard } from './admin.guard';

/**
 * The sign-in page is for someone who is not signed in. Anyone else (a bookmark, the address typed, Back after signing in) goes to the
 * page the address names, or home: they saw an empty form, as if they were signed out, and signing in on it as somebody else left the
 * first session open (LOGIN-09, 31 Dec 2026).
 *
 * Two kinds of signed-in people do belong here. Someone who is leaving: the saved login is removed only once this page is open, so
 * without this Sign out would lead back home. And someone whose account details did not load: the page says so (LOGIN-01).
 */
export const signInPageGuard: CanActivateFn = route => {
  const permissions = inject(PermissionService);
  if (!AdminGuard.isSignedIn() || inject(SessionService).isLeaving || permissions.userId === null) { return true; }
  return inject(Router).parseUrl(safeReturnUrl(route.queryParamMap.get('returnUrl')) ?? permissions.homePath());
};
