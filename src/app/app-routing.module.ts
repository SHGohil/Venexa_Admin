import { NgModule, inject } from '@angular/core';
import { Router, RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './auth/login/login.component';
import { PortalComponent } from './components/portal/portal.component';
import { PublicEnquiryComponent } from './components/public-enquiry/public-enquiry.component';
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
    path: 'auth/login',
    component: LoginComponent
  },
  {
    // The customer's private page: reached by its link only, no sign-in.
    path: 'portal/:token',
    title: 'Your booking',
    component: PortalComponent
  },
  {
    // The public enquiry page: no sign-in and none of the admin screens around it.
    path: 'enquire',
    title: 'Enquire about a date',
    component: PublicEnquiryComponent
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
