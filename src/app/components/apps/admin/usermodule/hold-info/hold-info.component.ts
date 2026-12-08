import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { HoldRow, HoldsService } from 'src/app/shared/services/holds.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/**
 * Shown in the event edit dialogs while the status is Tentative: when the hold lapses, a button to extend
 * it, and a warning if a colleague already holds the same venue, time slot and day. It only warns.
 */
@Component({
  selector: 'app-hold-info',
  templateUrl: './hold-info.component.html',
  styleUrls: ['./hold-info.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class HoldInfoComponent implements OnChanges {
  /** The status chosen in the dialog; the panel shows only for Tentative (1). */
  @Input() status: number | string | null = null;
  /** The status the event had when it was loaded, to tell a new hold from an existing one. */
  @Input() savedStatus: number | string | null = null;
  @Input() eventId: number | string | null = null;
  @Input() holdExpiresAt: string | null = null;
  @Input() venueIds: (number | string)[] | null = null;
  @Input() timeIds: (number | string)[] | null = null;
  @Input() date: string | Date | null = null;

  others: HoldRow[] = [];
  extending = false;

  private readonly holds = inject(HoldsService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly perm = inject(PermissionService);

  get isTentative(): boolean {
    return Number(this.status) === 1;
  }

  get id(): number | null {
    const n = Number(this.eventId);
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  /** True when the event was already tentative before this edit (so extending makes sense). */
  get alreadyHeld(): boolean {
    return Number(this.savedStatus) === 1;
  }

  get hoursLeft(): number | null {
    return this.holdExpiresAt ? (new Date(this.holdExpiresAt).getTime() - Date.now()) / 3_600_000 : null;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['status'] || changes['venueIds'] || changes['timeIds'] || changes['date'] || changes['eventId']) {
      this.loadOthers();
    }
  }

  private loadOthers(): void {
    const venues = (Array.isArray(this.venueIds) ? this.venueIds : []).filter(v => v !== '' && v != null);
    const times = (Array.isArray(this.timeIds) ? this.timeIds : []).filter(t => t !== '' && t != null);
    if (!this.isTentative || !this.date || !venues.length || !times.length || !this.perm.has('availability.view')) {
      this.others = [];
      return;
    }
    this.holds.others(venues, times, String(this.date), this.id).subscribe({
      next: rows => { this.others = rows; this.cdr.markForCheck(); },
      error: () => { this.others = []; this.cdr.markForCheck(); },
    });
  }

  extend(): void {
    const id = this.id;
    if (id === null) {
      return;
    }
    this.extending = true;
    this.holds.extend(id).subscribe({
      next: result => {
        this.extending = false;
        this.holdExpiresAt = result.holdExpiresAt;
        this.toast.success('Hold extended', 'It now lasts until ' + new Date(result.holdExpiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + '.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.extending = false;
        Swal.fire({
          icon: 'error',
          title: 'Could not extend the hold',
          text: apiErrorText(error, 'Please try again.'),
        });
      },
    });
  }
}
