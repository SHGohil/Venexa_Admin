import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import { NgSelectModule } from '@ng-select/ng-select';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionGuard } from 'src/app/shared/guard/permission.guard';
import { BookingCommonModule } from './booking-common.module';
import { EInvoicePanelComponent } from './einvoice-panel/einvoice-panel.component';
import { QuotesComponent } from './quotes/quotes.component';
import { QuotePrintComponent } from './quote-print/quote-print.component';
import { InvoicesComponent } from './invoices/invoices.component';
import { InvoiceViewComponent } from './invoice-view/invoice-view.component';
import { CreditNotesComponent } from './credit-notes/credit-notes.component';
import { PaymentsComponent } from './payments/payments.component';
import { PaymentLedgerComponent } from './payment-ledger/payment-ledger.component';
import { PaymentReceiptComponent } from './payment-receipt/payment-receipt.component';
import { EventDocumentsComponent } from './event-documents/event-documents.component';
import { SendPortalLinkComponent } from './send-portal-link/send-portal-link.component';
import { PeriodLedgerComponent } from './period-ledger/period-ledger.component';
import { CancellationsComponent } from './cancellations/cancellations.component';
import { AccountingComponent } from './accounting/accounting.component';
import { DocumentActionsComponent } from './document-actions/document-actions.component';
import { FinStatusComponent } from './fin-status/fin-status.component';
import { VendorsComponent } from './vendors/vendors.component';

/** R-33: Finance: quotes, invoices, payments, credit notes, cancellations and accounts export. Loaded only when one of its addresses is first opened (shared/routes/routes.ts). */
const routes: Routes = [
    {path:'quotes', title:'Quotes · TithiBook', component:QuotesComponent, canActivate:[PermissionGuard], data:{permission:'quotes.view'}},
    {path:'accounting', title:'Accounts export · TithiBook', component:AccountingComponent, canActivate:[PermissionGuard], data:{permission:'accounting.export'}},
    {path:'vendors', title:'Vendors and costs · TithiBook', component:VendorsComponent, canActivate:[PermissionGuard], data:{permission:'vendors.view'}},
    {path:'payments', title:'Payments · TithiBook', component:PaymentsComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'payments/received', title:'Money received · TithiBook', component:PeriodLedgerComponent, canActivate:[PermissionGuard], data:{permission:'payments.view', mode:'payments'}},
    {path:'credit-notes', title:'Credit notes · TithiBook', component:PeriodLedgerComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view', mode:'credits'}},
    {path:'payments/event/:id', title:'Event payments · TithiBook', component:PaymentLedgerComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'cancellations', title:'Cancellations · TithiBook', component:CancellationsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
    {path:'payments/:id/receipt', title:'Receipt · TithiBook', component:PaymentReceiptComponent, canActivate:[PermissionGuard], data:{permission:'payments.view'}},
    {path:'invoices', title:'Invoices · TithiBook', component:InvoicesComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view'}},
    {path:'invoices/:id', title:'Invoice · TithiBook', component:InvoiceViewComponent, canActivate:[PermissionGuard], data:{permission:'invoices.view'}},
    {path:'quotes/:id/print', title:'Quote · TithiBook', component:QuotePrintComponent, canActivate:[PermissionGuard], data:{permission:'quotes.view'}},
];

@NgModule({
  declarations: [QuotesComponent, QuotePrintComponent, InvoicesComponent, InvoiceViewComponent, CreditNotesComponent, PaymentsComponent, PaymentLedgerComponent, PaymentReceiptComponent, EventDocumentsComponent, SendPortalLinkComponent, PeriodLedgerComponent, CancellationsComponent, AccountingComponent, DocumentActionsComponent, FinStatusComponent],
  imports: [CommonModule, RouterModule.forChild(routes), FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule, BookingCommonModule, EInvoicePanelComponent],
})
export class FinanceAreaModule {}
