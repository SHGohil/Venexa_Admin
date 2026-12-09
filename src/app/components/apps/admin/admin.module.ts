import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CanMatchFn, RouterModule, Routes, UrlSegment } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgApexchartsModule } from 'ng-apexcharts';
import { DashboardComponent } from './dashboard/dashboard.component';
import { CountUpDirective } from './dashboard/count-up.directive';
import { DashKpisComponent } from './dashboard/sections/dash-kpis.component';
import { DashRevenueComponent } from './dashboard/sections/dash-revenue.component';
import { DashUpcomingComponent } from './dashboard/sections/dash-upcoming.component';
import { DashEnquiriesComponent } from './dashboard/sections/dash-enquiries.component';
import { DashAttentionComponent } from './dashboard/sections/dash-attention.component';
import { DashUtilisationComponent } from './dashboard/sections/dash-utilisation.component';
import { PermissionGuard } from 'src/app/shared/guard/permission.guard';
import { UsernotificationComponent } from './usernotification/usernotification.component';
import { ResetpasswordComponent } from './resetpassword/resetpassword.component';
import { BookingCommonModule } from './usermodule/booking-common.module';

/**
 * R-33: an area is chosen by the first part of the address (#/quotes/12 → finance) before anything is downloaded, so a person
 * opening the dashboard no longer loads every screen of the app. The addresses themselves are unchanged.
 */
function firstSegmentIn(paths: string[]): CanMatchFn {
  return (_route, segments: UrlSegment[]) => segments.length > 0 && paths.includes(segments[0].path);
}

const routes: Routes = [
    // Each screen names the permission it needs; the password page is open to everyone signed in.
    {path:'dashboard', title:'Dashboard · Venexa', component:DashboardComponent, canActivate:[PermissionGuard], data:{permission:'dashboard.view'}},
    {path:'notification', title:'Notifications · Venexa', component:UsernotificationComponent, canActivate:[PermissionGuard], data:{permission:'notifications.view'}},
    {path:'resetpassword', title:'Change password · Venexa', component:ResetpasswordComponent},
    { path: '', canMatch: [firstSegmentIn(['daily-query', 'todays-events', 'daily-report', 'confirmed-events', 'calendar', 'bookings'])], loadChildren: () => import('./usermodule/bookings-area.module').then(m => m.BookingsAreaModule) },
    { path: '', canMatch: [firstSegmentIn(['customers', 'follow-ups', 'assistant', 'messages'])], loadChildren: () => import('./usermodule/sales-area.module').then(m => m.SalesAreaModule) },
    { path: '', canMatch: [firstSegmentIn(['operations', 'function-sheets'])], loadChildren: () => import('./usermodule/operations-area.module').then(m => m.OperationsAreaModule) },
    { path: '', canMatch: [firstSegmentIn(['quotes', 'invoices', 'payments', 'credit-notes', 'cancellations', 'accounting', 'vendors'])], loadChildren: () => import('./usermodule/finance-area.module').then(m => m.FinanceAreaModule) },
    { path: '', canMatch: [firstSegmentIn(['insights'])], loadChildren: () => import('./usermodule/insights-area.module').then(m => m.InsightsAreaModule) },
];

@NgModule({
    declarations: [
    DashboardComponent,
    UsernotificationComponent,
    ResetpasswordComponent,
  ],
    imports: [
        CommonModule, RouterModule.forChild(routes), BookingCommonModule,
        SharedModule,NgSelectModule,
        NgApexchartsModule,
        CountUpDirective,
        DashKpisComponent, DashRevenueComponent, DashUpcomingComponent, DashEnquiriesComponent, DashAttentionComponent, DashUtilisationComponent,
    ]
})
export class AdminModule { }
