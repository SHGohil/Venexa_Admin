import { Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { ToastService } from '../services/toast.service';

/**
 * Keeps a screen to the people whose role allows it. Name the permission on the route:
 *
 *   { path: 'users', component: UsersComponent, canActivate: [PermissionGuard], data: { permission: 'users.view' } }
 *
 * Several permissions in an array mean "any of these". Someone who is not allowed lands on their home
 * page and is told which page they may not open (UI-38). This is a courtesy: it stops a screen opening
 * only to fail, and the API enforces the same permission regardless.
 */
@Injectable({ providedIn: 'root' })
export class PermissionGuard {
  private permissions = inject(PermissionService);
  private router = inject(Router);
  private toast = inject(ToastService);

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    const required = route.data['permission'] as string | string[] | undefined;
    // Further permissions the page's data needs, all of them: a page that opens and then fails every call helps nobody (CON-4, CON-5).
    const also = (route.data['alsoPermission'] as string[] | undefined) ?? [];
    const anyOf = Array.isArray(required) ? required : [required ?? ''];
    if (also.every(permission => this.permissions.has(permission)) && (!required || anyOf.some(permission => this.permissions.has(permission)))) {
      return true;
    }

    // With the server out of reach at the first sign-in nobody knows what this person may open. The sign-in page says so, tries again
    // and then comes back here (LOGIN-01).
    if (this.permissions.userId === null) {
      return this.router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
    }

    const title = route.routeConfig?.title;
    const page = typeof title === 'string' ? `“${title.replace(/\s*·\s*TithiBook$/, '')}”` : 'that page';
    this.toast.warning(`You do not have access to ${page}`, 'Ask an administrator if you need it.', 8000);
    return this.router.createUrlTree([this.permissions.homePath()]);
  }
}
