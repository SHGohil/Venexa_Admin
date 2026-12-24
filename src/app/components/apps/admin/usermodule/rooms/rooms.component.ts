import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { RoomRow, RoomsService } from 'src/app/shared/services/rooms.service';
import { ToastService } from 'src/app/shared/services/toast.service';

/** Which venues are made of which, and how much setup and clearing-up time each holds. A change is refused if it would double-sell a booking. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-rooms',
  templateUrl: './rooms.component.html',
  styleUrls: ['./rooms.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class RoomsComponent implements OnInit {
  private api = inject(RoomsService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the rooms on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  readonly bufferChoices = [0, 1, 2, 3];

  rooms: RoomRow[] = [];
  slots: string[] = [];
  loading = true;
  /** The rooms could not be loaded: said as such, not as an empty table. */
  failed = '';

  editing: RoomRow | null = null;
  before = 0;
  after = 0;
  parts = new Set<number>();
  saving = false;
  problems: string[] = [];
  problemCount = 0;
  checked = false;

  conflicts: string[] | null = null;

  ngOnInit(): void {
    this.load();
  }

  get canChange(): boolean {
    return this.perm.has('lookups.manage');
  }

  load(): void {
    this.failed = '';
    this.api.get().subscribe({
      next: view => { this.rooms = view.venues; this.slots = view.slotsInOrder; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.loading = false; if (!this.rooms.length) { this.failed = pageError(e); } this.cdr.markForCheck(); },
    });
  }

  nameOf(id: number): string {
    return this.rooms.find(r => r.venueId === id)?.name ?? `Venue ${id}`;
  }

  /** "East Hall + West Hall", or empty for a venue sold as one space. */
  partsText(room: RoomRow): string { return room.partIds.map(id => this.nameOf(id)).join(' + '); }

  /** "None", "1 slot", "2 slots". */
  slotText(n: number): string { return n ? `${n} slot${n > 1 ? 's' : ''}` : 'None'; }

  summary(room: RoomRow): string {
    const bits: string[] = [];
    if (room.partIds.length) { bits.push('Made of ' + room.partIds.map(id => this.nameOf(id)).join(' + ')); }
    if (room.bufferBefore) { bits.push(`${room.bufferBefore} slot${room.bufferBefore > 1 ? 's' : ''} setup`); }
    if (room.bufferAfter) { bits.push(`${room.bufferAfter} slot${room.bufferAfter > 1 ? 's' : ''} clearing up`); }
    return bits.join(' · ');
  }

  /** Other venues that can be chosen as parts of the one being edited. */
  get candidates(): RoomRow[] {
    return this.rooms.filter(r => r.venueId !== this.editing?.venueId);
  }

  open(room: RoomRow, dialog): void {
    this.editing = room;
    this.before = room.bufferBefore;
    this.after = room.bufferAfter;
    this.parts = new Set(room.partIds);
    this.problems = [];
    this.problemCount = 0;
    this.checked = false;
    this.modal.open(dialog, { size: 'lg', watchInputs: true });
  }

  togglePart(id: number): void {
    if (this.parts.has(id)) { this.parts.delete(id); } else { this.parts.add(id); }
    this.checked = false;
  }

  run(checkOnly: boolean): void {
    if (!this.editing) { return; }
    this.saving = true;
    this.problems = [];
    this.api.save(this.editing.venueId, { bufferBefore: Number(this.before), bufferAfter: Number(this.after), partIds: [...this.parts], checkOnly }).subscribe({
      next: () => {
        this.saving = false;
        if (checkOnly) {
          this.checked = true;
          this.toast.success('Fine', 'Every upcoming booking still fits.');
        } else {
          this.modal.dismissAll();
          this.toast.success('Saved', 'The rooms are updated and every upcoming booking was checked.');
          this.load();
        }
        this.cdr.markForCheck();
      },
      error: error => {
        this.saving = false;
        const body = error?.error;
        if (body?.problems) {
          this.problems = body.problems;
          this.problemCount = body.problemCount ?? body.problems.length;
        } else {
          this.problems = [apiErrorText(error, 'Please check the details.')];
          this.problemCount = 1;
        }
        this.cdr.markForCheck();
      },
    });
  }

  checkAll(): void {
    this.api.conflicts().subscribe({ next: list => { this.conflicts = list; this.cdr.markForCheck(); } });
  }
}
