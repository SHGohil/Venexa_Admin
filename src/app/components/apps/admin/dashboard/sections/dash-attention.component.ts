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
  /** Whether its checks have answered: "All in order" only once they all have (review N-FE-14). */
  readonly status = input<{ loading: boolean; failed: string[] }>({ loading: false, failed: [] });

  failedText(failed: string[]): string {
    return failed.length === 1 ? failed[0] : failed.slice(0, -1).join(', ') + ' and ' + failed[failed.length - 1];
  }
}
