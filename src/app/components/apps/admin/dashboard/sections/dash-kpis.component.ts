import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CountUpDirective } from '../count-up.directive';
import { Kpi } from '../dashboard.models';

/** The KPI cards. Each card is drawn from a ready-made `Kpi` (DashboardDataService.kpis); nothing is computed here. */
@Component({
  selector: 'app-dash-kpis',
  templateUrl: './dash-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, CountUpDirective],
})
export class DashKpisComponent {
  readonly kpis = input.required<Kpi[]>();
  /** A card's figures failed to load and the person asked to try again (by card key). */
  readonly retry = output<string>();
}
