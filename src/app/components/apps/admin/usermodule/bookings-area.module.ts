import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import { NgSelectModule } from '@ng-select/ng-select';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionGuard } from 'src/app/shared/guard/permission.guard';
import { unsavedChangesGuard } from 'src/app/shared/guard/unsaved-changes.guard';
import { BookingCommonModule } from './booking-common.module';
import { CalenderdatesComponent } from './calenderdates/calenderdates.component';
import { DailyreportComponent } from './dailyreport/dailyreport.component';
import { TodayseventsComponent } from './todaysevents/todaysevents.component';
import { ConfirmedeventsComponent } from './confirmedevents/confirmedevents.component';
import { BookingDetailComponent } from './booking-detail/booking-detail.component';
import { EventFinalCountComponent } from './event-final-count/event-final-count.component';
import { EventVendorCostsComponent } from './event-vendor-costs/event-vendor-costs.component';
import { AddqueryComponent } from './addquery/addquery.component';
import { BookingTableComponent } from './booking-table/booking-table.component';

/** R-33: Bookings: calendar, daily report, today's and confirmed events, the booking page and New Enquiry. Loaded only when one of its addresses is first opened (shared/routes/routes.ts). */
const routes: Routes = [
    {path:'daily-query', title:'New enquiry · TithiBook', component:AddqueryComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'events.create'}},
    {path:'todays-events', title:"Today's events · TithiBook", component:TodayseventsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'daily-report', title:'Daily report · TithiBook', component:DailyreportComponent, canActivate:[PermissionGuard], data:{permission:'reports.view', alsoPermission:['events.view']}},
    {path:'confirmed-events', title:'Confirmed events · TithiBook', component:ConfirmedeventsComponent, canActivate:[PermissionGuard], data:{permission:'events.view'}},
    {path:'calendar', title:'Calendar · TithiBook', component:CalenderdatesComponent, canActivate:[PermissionGuard], data:{permission:'calendar.view'}},
    {path:'bookings/:id', title:'Booking · TithiBook', component:BookingDetailComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'events.view'}},
];

@NgModule({
  declarations: [CalenderdatesComponent, DailyreportComponent, TodayseventsComponent, ConfirmedeventsComponent, BookingDetailComponent, AddqueryComponent, BookingTableComponent],
  imports: [CommonModule, RouterModule.forChild(routes), FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule, BookingCommonModule, EventVendorCostsComponent, EventFinalCountComponent],
})
export class BookingsAreaModule {}
