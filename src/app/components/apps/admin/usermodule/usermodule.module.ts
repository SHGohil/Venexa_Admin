import { CUSTOM_ELEMENTS_SCHEMA, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AddqueryComponent } from './addquery/addquery.component';
import { CalenderdatesComponent } from './calenderdates/calenderdates.component';
import { ChangerequestComponent } from './changerequest/changerequest.component';
import { ConfirmedeventsComponent } from './confirmedevents/confirmedevents.component';
import { DailyreportComponent } from './dailyreport/dailyreport.component';
import { EditeventComponent } from './editevent/editevent.component';
import { SpecialdatesComponent } from './specialdates/specialdates.component';
import { TodayseventsComponent } from './todaysevents/todaysevents.component';
import {UsersComponent} from './users/users.component'
import { RolesComponent } from './roles/roles.component';
import { AuditComponent } from './audit/audit.component';
import { CustomersComponent } from './customers/customers.component';
import { FollowupsComponent } from './followups/followups.component';
import { EventFollowupsComponent } from './event-followups/event-followups.component';
import { HoldInfoComponent } from './hold-info/hold-info.component';
import { BusinessSettingsComponent } from './business-settings/business-settings.component';
import { RateCardComponent } from './rate-card/rate-card.component';
import { PricingComponent } from './pricing/pricing.component';
import { MasterDataComponent } from './master-data/master-data.component';
import { QuotesComponent } from './quotes/quotes.component';
import { QuotePrintComponent } from './quote-print/quote-print.component';
import { InvoicesComponent } from './invoices/invoices.component';
import { InvoiceViewComponent } from './invoice-view/invoice-view.component';
import { PaymentsComponent } from './payments/payments.component';
import { AccountingComponent } from './accounting/accounting.component';
import { CreditNotesComponent } from './credit-notes/credit-notes.component';
import { DocumentActionsComponent } from './document-actions/document-actions.component';
import { EventDocumentsComponent } from './event-documents/event-documents.component';
import { DocumentsSettingsComponent } from './documents-settings/documents-settings.component';
import { AssistantComponent } from './assistant/assistant.component';
import { BookingTableComponent } from './booking-table/booking-table.component';
import { BookingDetailComponent } from './booking-detail/booking-detail.component';
import { FinStatusComponent } from './fin-status/fin-status.component';
import { AssistantSettingsComponent } from './assistant-settings/assistant-settings.component';
import { OperationsDayComponent } from './operations-day/operations-day.component';
import { OperationsEventComponent } from './operations-event/operations-event.component';
import { ChecklistSettingsComponent } from './checklist-settings/checklist-settings.component';
import { SettingsNavComponent } from './settings-nav/settings-nav.component';
import { SettingsHomeComponent } from './settings-home/settings-home.component';
import { AccountingSettingsComponent } from './accounting-settings/accounting-settings.component';
import { PaymentLedgerComponent } from './payment-ledger/payment-ledger.component';
import { PaymentReceiptComponent } from './payment-receipt/payment-receipt.component';
import { MessagesComponent } from './messages/messages.component';
import { InsightsComponent } from './insights/insights.component';
import { RoomsComponent } from './rooms/rooms.component';
import { PortalSettingsComponent } from './portal-settings/portal-settings.component';
import { CancellationSettingsComponent } from './cancellation-settings/cancellation-settings.component';
import { CancelBookingComponent } from './cancel-booking/cancel-booking.component';
import { MoveBookingComponent } from './move-booking/move-booking.component';
import { AutomationSettingsComponent } from './automation-settings/automation-settings.component';
import { CancellationsComponent } from './cancellations/cancellations.component';
import { PeriodLedgerComponent } from './period-ledger/period-ledger.component';
import { SendPortalLinkComponent } from './send-portal-link/send-portal-link.component';
import { PrivacySettingsComponent } from './privacy-settings/privacy-settings.component';
import { DataImportComponent } from './data-import/data-import.component';
import { SetupChecklistComponent } from './setup-checklist/setup-checklist.component';
import { PublicEnquirySettingsComponent } from './public-enquiry-settings/public-enquiry-settings.component';
import { FunctionSheetsComponent } from './function-sheets/function-sheets.component';
import { FunctionSheetEditorComponent } from './function-sheet-editor/function-sheet-editor.component';
import { FunctionSheetPrintComponent } from './function-sheet-print/function-sheet-print.component';
import { CdkMenuModule } from '@angular/cdk/menu';
import { UsersService } from 'src/app/shared/services/users.service';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgApexchartsModule } from "ng-apexcharts";
import { SharedModule } from 'src/app/shared/shared.module';

@NgModule({
  declarations: [
    CreditNotesComponent,
    DocumentActionsComponent,
    EventDocumentsComponent,
    DocumentsSettingsComponent,
    AssistantComponent,
    BookingTableComponent,
    BookingDetailComponent,
    FinStatusComponent,
    AssistantSettingsComponent,
    OperationsDayComponent,
    OperationsEventComponent,
    ChecklistSettingsComponent,
    SettingsNavComponent,
    SettingsHomeComponent,
    AccountingComponent,
    AccountingSettingsComponent,
    AddqueryComponent,
    CalenderdatesComponent,
    ChangerequestComponent,
    ConfirmedeventsComponent,
    DailyreportComponent,
    EditeventComponent,
    SpecialdatesComponent,
    TodayseventsComponent,
    UsersComponent,
    RolesComponent,
    AuditComponent,
    CustomersComponent,
    FollowupsComponent,
    EventFollowupsComponent,
    HoldInfoComponent,
    BusinessSettingsComponent,
    RateCardComponent,
    PricingComponent,
    MasterDataComponent,
    QuotesComponent,
    QuotePrintComponent,
    InvoicesComponent,
    InvoiceViewComponent,
    PaymentsComponent,
    PaymentLedgerComponent,
    PaymentReceiptComponent,
    MessagesComponent,
    InsightsComponent,
    RoomsComponent,
    PublicEnquirySettingsComponent,
    PortalSettingsComponent,
    CancellationSettingsComponent,
    CancelBookingComponent,
    MoveBookingComponent,
    AutomationSettingsComponent,
    CancellationsComponent,
    PeriodLedgerComponent,
    SendPortalLinkComponent,
    PrivacySettingsComponent,
    DataImportComponent,
    SetupChecklistComponent,
    FunctionSheetsComponent,
    FunctionSheetEditorComponent,
    FunctionSheetPrintComponent
  ],
  imports: [
    CommonModule,RouterModule,ReactiveFormsModule,CdkMenuModule,NgSelectModule,NgApexchartsModule,
    FormsModule,SharedModule
  ],
  exports:[
    AssistantComponent,
    BookingDetailComponent,
    OperationsDayComponent,
    OperationsEventComponent,
    AccountingComponent,
    AddqueryComponent,
    CalenderdatesComponent,
    ChangerequestComponent,
    ConfirmedeventsComponent,
    DailyreportComponent,
    EditeventComponent,
    SpecialdatesComponent,
    TodayseventsComponent,
    CustomersComponent,
    FollowupsComponent,
    QuotesComponent,
    QuotePrintComponent,
    InvoicesComponent,
    InvoiceViewComponent,
    PaymentsComponent,
    PaymentLedgerComponent,
    PaymentReceiptComponent,
    MessagesComponent,
    CancellationsComponent,
    PeriodLedgerComponent
  ],
  providers:[
 UsersService,

  ]
})
export class UsermoduleModule { }
