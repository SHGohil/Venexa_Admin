import { NgModule, inject } from '@angular/core';
import { RouteReuseStrategy, Router, RouterModule, Routes } from '@angular/router';
import { ContentComponent } from "./shared/components/layout/content/content.component";
import { content } from "./shared/routes/routes";
import { CommonModule } from '@angular/common';
import { AdminGuard } from './shared/guard/admin.guard';
import { openWindowGuard } from './shared/guard/open-window.guard';
import { signInPageGuard } from './shared/guard/sign-in-page.guard';
import { PermissionService } from './shared/services/permission.service';
import { RecordRouteReuseStrategy } from './shared/utils/record-route-reuse.strategy';

/** Home for someone signed in: the first screen their role may open, so nobody is told about a page they did not ask for. */
const home = (): string => AdminGuard.isSignedIn() ? inject(PermissionService).homePath() : '/auth/login';

const routes: Routes = [
  {
    // The site's own address, and (through '**' below) any address that is not a page: home for someone signed in, the sign-in
    // page for anyone else. A signed-in person was always sent to sign in again (review N-UI-6, 13 Dec 2026).
    path: '',
    redirectTo: home,
    pathMatch: 'full'
  },
  {
    // The sign-in page and the two customer pages below load on their own: a customer opening their link does not
    // download them in the staff app's main bundle, and the staff app does not carry them after sign-in.
    path: 'auth/login',
    title: 'Sign in · TithiBook',   // without one the tab kept the name of the last page after signing out (LOGIN-14)
    canActivate: [signInPageGuard],
    loadComponent: () => import('./auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    // The customer's private page: reached by its link only, no sign-in.
    path: 'portal/:token',
    title: 'Your booking',
    loadComponent: () => import('./components/portal/portal.component').then(m => m.PortalComponent)
  },
  {
    // A portal address cut short or run on (no secret, or extra parts after it): the customer page says it is not available,
    // instead of the staff sign-in page (review P-11).
    path: 'portal',
    children: [{ path: '**', title: 'Your booking', loadComponent: () => import('./components/portal/portal.component').then(m => m.PortalComponent) }],
  },
  {
    // The public enquiry page: no sign-in and none of the admin screens around it.
    path: 'enquire',
    title: 'Enquire about a date',
    loadComponent: () => import('./components/public-enquiry/public-enquiry.component').then(m => m.PublicEnquiryComponent)
  },
  {
    // Addresses from before the /admin prefix was dropped (bookmarks, links already sent, the API's setup links):
    // #/admin/payments/event/12?x=1 goes to #/payments/event/12?x=1.
    path: 'admin',
    children: [{
      path: '**',
      redirectTo: ({ url, queryParams, fragment }) =>
        inject(Router).createUrlTree(url.length ? ['/', ...url.map(s => s.path)] : [home()], { queryParams, fragment: fragment ?? undefined }),
    }],
  },
  {
    path: '',
    component: ContentComponent,
    canActivate: [AdminGuard],
    canActivateChild: [openWindowGuard],   // from one staff page to another
    canDeactivate: [openWindowGuard],      // out of the staff pages
    children: content
  },
  {
    // Straight to the same place as the root: Angular does not follow a second redirect after this one, so pointing at '' landed
    // on the guarded screens' empty path instead (review N-UI-6).
    path: '**',
    redirectTo: home
  }
];

@NgModule({
  imports: [[RouterModule.forRoot(routes, {
    
    anchorScrolling: 'enabled',
    useHash : true,
    scrollPositionRestoration: 'enabled',
    
})
],
],
  // another record in the address opens a fresh page, instead of leaving the first record on screen
  providers: [{ provide: RouteReuseStrategy, useClass: RecordRouteReuseStrategy }],
  exports: [RouterModule]
})
export class AppRoutingModule { }
