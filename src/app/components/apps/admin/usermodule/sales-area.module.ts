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
import { CustomersComponent } from './customers/customers.component';
import { FollowupsComponent } from './followups/followups.component';
import { AssistantComponent } from './assistant/assistant.component';
import { MessagesComponent } from './messages/messages.component';

/** R-33: Sales: customers, follow-ups, the assistant and messages. Loaded only when one of its addresses is first opened (shared/routes/routes.ts). */
const routes: Routes = [
    {path:'messages', title:'Messages · TithiBook', component:MessagesComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'messages.view'}},
    {path:'assistant', title:'Assistant · TithiBook', component:AssistantComponent, canActivate:[PermissionGuard], data:{permission:'assist.use'}},
    {path:'assistant/:id', title:'Assistant · TithiBook', component:AssistantComponent, canActivate:[PermissionGuard], data:{permission:'assist.use'}},
    {path:'follow-ups', title:'Follow-ups · TithiBook', component:FollowupsComponent, canActivate:[PermissionGuard], data:{permission:'followups.view'}},
    {path:'customers', title:'Customers · TithiBook', component:CustomersComponent, canActivate:[PermissionGuard], data:{permission:'customers.view'}},
];

@NgModule({
  declarations: [CustomersComponent, FollowupsComponent, AssistantComponent, MessagesComponent],
  imports: [CommonModule, RouterModule.forChild(routes), FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule, BookingCommonModule],
})
export class SalesAreaModule {}
