import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { DAY, DashEvent, Load, spanDays, startOfDay } from '../dashboard.models';

/** Confirmed and tentative bookings in the next 60 days, soonest first; each opens the booking. */
@Component({
  selector: 'app-dash-upcoming',
  templateUrl: './dash-upcoming.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, SharedModule],
})
export class DashUpcomingComponent {
  readonly bookings = input.required<Load<{ upcoming: DashEvent[] }>>();
  readonly canCreate = input(false);
  readonly canCalendar = input(false);
  readonly open = output<DashEvent>();
  readonly retry = output<void>();

  private readonly today = startOfDay(new Date()).getTime();

  /** "Today", "Tomorrow", "In 5 days", or "Today, day 2 of 3" for a booking of several days that is under way (DASH-03). */
  relDay(e: DashEvent): string {
    if (!e.date) { return ''; }
    const days = Math.round((startOfDay(e.date).getTime() - this.today) / DAY);
    if (days < 0) { return `Today, day ${1 - days} of ${spanDays(e.date, e.endDate ?? e.date)}`; }
    return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  }

  isToday(d: Date | null): boolean { return !!d && startOfDay(d).getTime() === this.today; }

  rows(): DashEvent[] {
    const b = this.bookings();
    return b.state === 'ready' ? b.data.upcoming : [];
  }
}
