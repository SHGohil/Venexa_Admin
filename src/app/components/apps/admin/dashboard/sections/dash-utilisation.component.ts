import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { InsightUse } from 'src/app/shared/services/insights.service';
import { Load } from '../dashboard.models';

/** How much of each venue's slots is booked over the next 30 days (GET Insights venueUse). */
@Component({
  selector: 'app-dash-utilisation',
  templateUrl: './dash-utilisation.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
})
export class DashUtilisationComponent {
  readonly use = input.required<Load<{ rows: InsightUse[]; overall: number; count: number }>>();
  readonly retry = output<void>();
}
