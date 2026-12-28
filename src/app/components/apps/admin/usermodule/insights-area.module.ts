import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import { NgSelectModule } from '@ng-select/ng-select';
import { SharedModule } from 'src/app/shared/shared.module';
import { VxChartComponent } from 'src/app/shared/components/vx-chart/vx-chart.component';
import { PermissionGuard } from 'src/app/shared/guard/permission.guard';
import { BookingCommonModule } from './booking-common.module';
import { InsightsComponent } from './insights/insights.component';

/** R-33: Business reports (the only area that needs the chart library). Loaded only when one of its addresses is first opened (shared/routes/routes.ts). */
const routes: Routes = [
    {path:'insights', title:'Business reports · TithiBook', component:InsightsComponent, canActivate:[PermissionGuard], data:{permission:'reports.view'}},
];

@NgModule({
  declarations: [InsightsComponent],
  imports: [CommonModule, RouterModule.forChild(routes), FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule, BookingCommonModule, VxChartComponent],
})
export class InsightsAreaModule {}
