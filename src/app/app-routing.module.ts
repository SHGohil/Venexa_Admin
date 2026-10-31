import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './auth/login/login.component';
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
    // The public enquiry page: no sign-in and none of the admin screens around it.
    path: 'enquire',
    title: 'Enquire about a date',
    component: PublicEnquiryComponent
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
