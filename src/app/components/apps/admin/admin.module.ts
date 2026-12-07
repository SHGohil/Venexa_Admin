import { unsavedChangesGuard } from 'src/app/shared/guard/unsaved-changes.guard';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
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
import {UsermoduleModule} from './usermodule/usermodule.module';
import { UsernotificationComponent } from './usernotification/usernotification.component';
import { ResetpasswordComponent } from './resetpassword/resetpassword.component'
import { AddqueryComponent } from './usermodule/addquery/addquery.component';
import { TodayseventsComponent } from './usermodule/todaysevents/todaysevents.component';
import { DailyreportComponent } from './usermodule/dailyreport/dailyreport.component';
import { ConfirmedeventsComponent } from './usermodule/confirmedevents/confirmedevents.component';
import { BookingDetailComponent } from './usermodule/booking-detail/booking-detail.component';
import { CalenderdatesComponent } from './usermodule/calenderdates/calenderdates.component';
import { CustomersComponent } from './usermodule/customers/customers.component';
import { FollowupsComponent } from './usermodule/followups/followups.component';
import { QuotesComponent } from './usermodule/quotes/quotes.component';
import { QuotePrintComponent } from './usermodule/quote-print/quote-print.component';
import { InvoicesComponent } from './usermodule/invoices/invoices.component';
import { InvoiceViewComponent } from './usermodule/invoice-view/invoice-view.component';
import { PaymentsComponent } from './usermodule/payments/payments.component';
import { AccountingComponent } from './usermodule/accounting/accounting.component';
import { AssistantComponent } from './usermodule/assistant/assistant.component';
import { OperationsDayComponent } from './usermodule/operations-day/operations-day.component';
import { OperationsEventComponent } from './usermodule/operations-event/operations-event.component';
import { PaymentLedgerComponent } from './usermodule/payment-ledger/payment-ledger.component';
import { CancellationsComponent } from './usermodule/cancellations/cancellations.component';
import { PeriodLedgerComponent } from './usermodule/period-ledger/period-ledger.component';
import { PaymentReceiptComponent } from './usermodule/payment-receipt/payment-receipt.component';
import { MessagesComponent } from './usermodule/messages/messages.component';
import { InsightsComponent } from './usermodule/insights/insights.component';
import { FunctionSheetsComponent } from './usermodule/function-sheets/function-sheets.component';
import { FunctionSheetEditorComponent } from './usermodule/function-sheet-editor/function-sheet-editor.component';
import { FunctionSheetPrintComponent } from './usermodule/function-sheet-print/function-sheet-print.component';

// daily-query/todays-events/daily-report/confirmed-events/calendar were
// previously only reachable embedded inside the dashboard's tab-switcher
// (no route of their own) - promoted to real routes here at the user's
// request to "rearrange... remove from home page and add another page".
// The components themselves are unchanged; UsermoduleModule (imported
// below) already declares and exports all five, so no new declarations
// are needed here, just routes pointing at them.
const routes: Routes = [
    // Each screen names the permission it needs; the password page is open to everyone signed in.
    {path:'dashboard', title:'Dashboard · Venexa', component:DashboardComponent, canActivate:[PermissionGuard], data:{permission:'dashboard.view'}},
    {path:'notification', title:'Notifications · Venexa', component:UsernotificationComponent, canActivate:[PermissionGuard], data:{permission:'notifications.view'}},
    {path:'resetpassword', title:'Change password · Venexa', component:ResetpasswordComponent},
    {path:'daily-query', title:'Daily query · Venexa', component:AddqueryComponent, canActivate:[PermissionGuard], data:{permission:'events.create'}},
    {path:'todays-events', title:"Today's events · Venexa", component:TodayseventsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'daily-report', title:'Daily report · Venexa', component:DailyreportComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'confirmed-events', title:'Confirmed events · Venexa', component:ConfirmedeventsComponent, canActivate:[PermissionGuard], data:{permission:'events.view'}},
    {path:'calendar', title:'Calendar · Venexa', component:CalenderdatesComponent, canActivate:[PermissionGuard], data:{permission:'calendar.view'}},
    {path:'bookings/:id', title:'Booking · Venexa', component:BookingDetailComponent, canActivate:[PermissionGuard], data:{permission:'events.view'}},
    {path:'quotes', title:'Quotes · Venexa', component:QuotesComponent, canActivate:[PermissionGuard], data:{permission:'quotes.view'}},
    {path:'function-sheets', title:'Function sheets · Venexa', component:FunctionSheetsComponent, canActivate:[PermissionGuard], data:{permission:'functionsheets.view'}},
    {path:'function-sheets/event/:id', title:'Function sheet · Venexa', component:FunctionSheetEditorComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'functionsheets.view'}},
    {path:'function-sheets/event/:id/print', title:'Function sheet · Venexa', component:FunctionSheetPrintComponent, canActivate:[PermissionGuard], data:{permission:'functionsheets.view'}},
    {path:'insights', title:'Business reports · Venexa', component:InsightsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'messages', title:'Messages · Venexa', component:MessagesComponent, canActivate:[PermissionGuard], data:{permission:'messages.view'}},
    {path:'assistant', title:'Assistant · Venexa', component:AssistantComponent, canActivate:[PermissionGuard], data:{permission:'assist.use'}},
    {path:'assistant/:id', title:'Assistant · Venexa', component:AssistantComponent, canActivate:[PermissionGuard], data:{permission:'assist.use'}},
    {path:'operations', title:'Day operations · Venexa', component:OperationsDayComponent, canActivate:[PermissionGuard], data:{permission:'operations.view'}},
    {path:'operations/event/:id', title:'Event operations · Venexa', component:OperationsEventComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'operations.view'}},
    {path:'accounting', title:'Accounts export · Venexa', component:AccountingComponent, canActivate:[PermissionGuard], data:{permission:'accounting.export'}},
    {path:'payments', title:'Payments · Venexa', component:PaymentsComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'payments/received', title:'Money received · Venexa', component:PeriodLedgerComponent, canActivate:[PermissionGuard], data:{permission:'payments.view', mode:'payments'}},
    {path:'credit-notes', title:'Credit notes · Venexa', component:PeriodLedgerComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view', mode:'credits'}},
    {path:'payments/event/:id', title:'Event payments · Venexa', component:PaymentLedgerComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'cancellations', title:'Cancellations · Venexa', component:CancellationsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'payments/:id/receipt', title:'Receipt · Venexa', component:PaymentReceiptComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'invoices', title:'Invoices · Venexa', component:InvoicesComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view'}},
    {path:'invoices/:id', title:'Invoice · Venexa', component:InvoiceViewComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view'}},
    {path:'quotes/:id/print', title:'Quote · Venexa', component:QuotePrintComponent, canActivate:[PermissionGuard], data:{permission:'quotes.view'}},
    {path:'follow-ups', title:'Follow-ups · Venexa', component:FollowupsComponent, canActivate:[PermissionGuard], data:{permission:'followups.view'}},
    {path:'customers', title:'Customers · Venexa', component:CustomersComponent, canActivate:[PermissionGuard], data:{permission:'customers.view'}},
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
        NgApexchartsModule,
        CountUpDirective,
        DashKpisComponent, DashRevenueComponent, DashUpcomingComponent, DashEnquiriesComponent, DashAttentionComponent, DashUtilisationComponent,
    ]
})
export class AdminModule { }
