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
import { OperationsDayComponent } from './operations-day/operations-day.component';
import { OperationsEventComponent } from './operations-event/operations-event.component';
import { FunctionSheetsComponent } from './function-sheets/function-sheets.component';
import { FunctionSheetEditorComponent } from './function-sheet-editor/function-sheet-editor.component';
import { FunctionSheetPrintComponent } from './function-sheet-print/function-sheet-print.component';

/** R-33: Event operations: the day view, the event page and function sheets. Loaded only when one of its addresses is first opened (shared/routes/routes.ts). */
const routes: Routes = [
    {path:'function-sheets', title:'Function sheets · TithiBook', component:FunctionSheetsComponent, canActivate:[PermissionGuard], data:{permission:'functionsheets.view'}},
    {path:'function-sheets/event/:id', title:'Function sheet · TithiBook', component:FunctionSheetEditorComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'functionsheets.view'}},
    {path:'function-sheets/event/:id/print', title:'Function sheet · TithiBook', component:FunctionSheetPrintComponent, canActivate:[PermissionGuard], data:{permission:'functionsheets.view'}},
    {path:'operations', title:'Day operations · TithiBook', component:OperationsDayComponent, canActivate:[PermissionGuard], data:{permission:'operations.view'}},
    {path:'operations/event/:id', title:'Event operations · TithiBook', component:OperationsEventComponent, canActivate:[PermissionGuard], canDeactivate:[unsavedChangesGuard], data:{permission:'operations.view'}},
];

@NgModule({
  declarations: [OperationsDayComponent, OperationsEventComponent, FunctionSheetsComponent, FunctionSheetEditorComponent, FunctionSheetPrintComponent],
  imports: [CommonModule, RouterModule.forChild(routes), FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule, BookingCommonModule],
})
export class OperationsAreaModule {}
