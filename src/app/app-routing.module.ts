import { NgModule, inject } from '@angular/core';
import { Router, RouterModule, Routes } from '@angular/router';
import { ContentComponent } from "./shared/components/layout/content/content.component";
import { content } from "./shared/routes/routes";
import { CommonModule } from '@angular/common';
import { AdminGuard } from './shared/guard/admin.guard';

const routes: Routes = [
  {
    path: '',
    redirectTo: '/auth/login',
    pathMatch: 'full'
  },
  {
    // The sign-in page and the two customer pages below load on their own: a customer opening their link does not
    // download them in the staff app's main bundle, and the staff app does not carry them after sign-in.
    path: 'auth/login',
    loadComponent: () => import('./auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    // The customer's private page: reached by its link only, no sign-in.
    path: 'portal/:token',
    title: 'Your booking',
    loadComponent: () => import('./components/portal/portal.component').then(m => m.PortalComponent)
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
        inject(Router).createUrlTree(['/', ...(url.length ? url.map(s => s.path) : ['dashboard'])], { queryParams, fragment: fragment ?? undefined }),
    }],
  },
  {
    path: '',
    component: ContentComponent,
    canActivate: [AdminGuard],
    children: content
  },
  {
    path: '**',
    redirectTo: ''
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
  exports: [RouterModule]
})
export class AppRoutingModule { }
