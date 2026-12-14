import { ChangeDetectionStrategy, Component, EventEmitter, HostBinding, Input, Output, inject } from '@angular/core';
import { PermissionService } from 'src/app/shared/services/permission.service';

/**
 * The booking list used by the Daily Report, Today's Events and Confirmed Events: one row per booking as the API sent it
 * (no status or money worked out here). A row opens the shared booking dialog through (open); the arrow goes to the booking page.
 * Phones get one card per row from the design system's table rules. Hook for the specs: tr.bk-row.
 */
@Component({
  selector: 'app-booking-table',
  templateUrl: './booking-table.component.html',
  styleUrls: ['./booking-table.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class BookingTableComponent {
  readonly perm = inject(PermissionService);
  @Input() rows: any[] = [];
  /** Show how long an open enquiry or hold has waited (the Daily Report's enquiry and hold tabs). */
  @Input() daysOpen = false;
  @Output() open = new EventEmitter<any>();
  /** On a phone, each card keeps only date, guest, halls and status (Confirmed Events: review, UI improvement 5). */
  @HostBinding('class.bk-compact') @Input() compact = false;

  /** A Tentative booking whose hold time (from the server) has passed; the server returns it to Open on its next sweep. */
  isLapsed(e: any): boolean {
    return Number(e?.eventStatusId) === 1 && !!e?.holdExpiresAt && Date.parse(e.holdExpiresAt) < Date.now();
  }

  isMultiDay(e: any): boolean {
    return !!e?.eventEndDate && String(e.eventEndDate).slice(0, 10) !== String(e.eventDate ?? '').slice(0, 10);
  }

  /**
   * Calendar days since it was logged: 0 the same day. Rounding the hours up said "1 day open" a minute after logging (review N-UI-14).
   */
  days(createdDate: string, now = new Date()): number {
    const made = new Date(createdDate);
    if (isNaN(made.getTime())) return 0;
    const dayOf = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.max(0, Math.round((dayOf(now) - dayOf(made)) / 86_400_000));
  }

  names(list: any[] | null | undefined, key: string): string {
    return (list ?? []).map(x => x?.[key]).filter(Boolean).join(', ');
  }

  sameName(a: string | null, b: string | null): boolean {
    return (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
  }
}
