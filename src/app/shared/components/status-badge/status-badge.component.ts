import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

// One status language for the four event states, used everywhere a booking's
// status is shown - replaces the icon-only verify.svg/danger.svg/Close_MD.svg
// badges that had no text label. Mapping matches the dashboard's activity
// feed exactly (eventStatusId 2/1/3/else -> Confirmed/Tentative/Lost/Open).
@Component({
    selector: 'app-status-badge',
    templateUrl: './status-badge.component.html',
    styleUrls: ['./status-badge.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class StatusBadgeComponent {
  @Input() eventStatusId: number | null | undefined;
  /**
   * The booking's last day (its end date, or its date for a one-day event). Given, a Confirmed booking whose last day has gone reads
   * "Completed": an event held last month still said "Confirmed", as if it were to come (review, UI improvement 11). The status
   * itself stays Confirmed; this is only how it reads.
   */
  @Input() lastDay: string | Date | null | undefined;

  get completed(): boolean {
    if (this.eventStatusId !== 2 || !this.lastDay) { return false; }
    const day = String(this.lastDay instanceof Date ? this.lastDay.toISOString() : this.lastDay).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { return false; }
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return day < today;
  }

  get label(): string {
    if (this.completed) { return 'Completed'; }
    switch (this.eventStatusId) {
      case 2: return 'Confirmed';
      case 1: return 'Tentative';
      case 3: return 'Lost';
      default: return 'Open';
    }
  }

  get variant(): string {
    if (this.completed) { return 'neutral'; }
    switch (this.eventStatusId) {
      case 2: return 'confirmed';
      case 1: return 'tentative';
      case 3: return 'lost';
      default: return 'open';
    }
  }
}
