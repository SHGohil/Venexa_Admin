import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { Attention } from '../dashboard.models';

/** What needs a person today: only items backed by a real count from the API, each linking to where it is dealt with. */
@Component({
  selector: 'app-dash-attention',
  templateUrl: './dash-attention.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule, SharedModule],
})
export class DashAttentionComponent {
  readonly items = input.required<Attention[]>();
  /** Raise the list as an alert (background work failing). */
  readonly urgent = input(false);
}
