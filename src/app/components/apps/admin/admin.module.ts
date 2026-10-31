import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgApexchartsModule } from 'ng-apexcharts';
import { DashboardComponent } from './dashboard/dashboard.component';
import { PermissionGuard } from 'src/app/shared/guard/permission.guard';
import {UsermoduleModule} from './usermodule/usermodule.module';
import { UsernotificationComponent } from './usernotification/usernotification.component';
import { ResetpasswordComponent } from './resetpassword/resetpassword.component'
import { AddqueryComponent } from './usermodule/addquery/addquery.component';
import { TodayseventsComponent } from './usermodule/todaysevents/todaysevents.component';
import { DailyreportComponent } from './usermodule/dailyreport/dailyreport.component';
import { ConfirmedeventsComponent } from './usermodule/confirmedevents/confirmedevents.component';
import { CalenderdatesComponent } from './usermodule/calenderdates/calenderdates.component';

// daily-query/todays-events/daily-report/confirmed-events/calendar were
// previously only reachable embedded inside the dashboard's tab-switcher
// (no route of their own) - promoted to real routes here at the user's
// request to "rearrange... remove from home page and add another page".
// The components themselves are unchanged; UsermoduleModule (imported
// below) already declares and exports all five, so no new declarations
// are needed here, just routes pointing at them.
const routes: Routes = [
    // Each screen names the permission it needs; the password page is open to everyone signed in.
    {path:'dashboard', component:DashboardComponent, canActivate:[PermissionGuard], data:{permission:'dashboard.view'}},
    {path:'notification', component:UsernotificationComponent, canActivate:[PermissionGuard], data:{permission:'notifications.view'}},
    {path:'resetpassword', component:ResetpasswordComponent},
    {path:'daily-query', component:AddqueryComponent, canActivate:[PermissionGuard], data:{permission:'events.create'}},
    {path:'todays-events', component:TodayseventsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'daily-report', component:DailyreportComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'confirmed-events', component:ConfirmedeventsComponent, canActivate:[PermissionGuard], data:{permission:'events.view'}},
    {path:'calendar', component:CalenderdatesComponent, canActivate:[PermissionGuard], data:{permission:'calendar.view'}},
];

@NgModule({
    declarations: [    
    DashboardComponent,
    UsernotificationComponent,
    ResetpasswordComponent,
  ],
    imports: [
        CommonModule, RouterModule.forChild(routes),UsermoduleModule,
        SharedModule,NgSelectModule,
        NgApexchartsModule
    ]
})
export class AdminModule { }
