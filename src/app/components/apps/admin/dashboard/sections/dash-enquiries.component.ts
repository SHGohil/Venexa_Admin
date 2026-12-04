import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { FollowUpRow, followUpTypeLabel } from 'src/app/shared/services/follow-ups.service';
import { DashEvent, Load } from '../dashboard.models';

/** Open and tentative enquiries for upcoming dates, newest first, with each one's next follow-up. Rows open the booking. */
@Component({
  selector: 'app-dash-enquiries',
  templateUrl: './dash-enquiries.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, SharedModule],
})
export class DashEnquiriesComponent {
  readonly bookings = input.required<Load<{ enquiries: DashEvent[] }>>();
  /** Null when this person cannot see follow-ups (the column is left out). */
  readonly followUps = input<Load<Map<number, FollowUpRow>> | null>(null);
  readonly canCreate = input(false);
  readonly canFollowUps = input(false);
  readonly canReports = input(false);
  readonly open = output<DashEvent>();
  readonly retry = output<void>();

  rows(): DashEvent[] {
    const b = this.bookings();
    return b.state === 'ready' ? b.data.enquiries : [];
  }

  /** The next follow-up of a booking: a row, 'none', or 'unknown' while loading or after a failure. */
  next(e: DashEvent): FollowUpRow | 'none' | 'unknown' {
    const f = this.followUps();
    if (!f || f.state !== 'ready') { return 'unknown'; }
    return f.data.get(e.id) ?? 'none';
  }

  followUpsFailed(): boolean { return this.followUps()?.state === 'error'; }

  typeLabel(row: FollowUpRow): string { return followUpTypeLabel(row.type); }

  initials(name: string): string {
    const parts = (name || '?').trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  asRow(v: FollowUpRow | 'none' | 'unknown'): FollowUpRow | null { return typeof v === 'string' ? null : v; }
}
