import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MASTER_LISTS, MasterDataService, MasterList } from 'src/app/shared/services/master-data.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { Latest } from 'src/app/shared/utils/latest';
import { ActivatedRoute } from '@angular/router';

/**
 * One screen for the reference lists the booking forms draw on (venues, time slots, food types, event types,
 * lead sources, lost reasons). Each list is described by a MasterList entry, so adding a list is a data change.
 * Retiring an entry (untick Active) hides it from new bookings while old events keep its name.
 */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-master-data',
  templateUrl: './master-data.component.html',
  styleUrls: ['./master-data.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MasterDataComponent implements OnInit {
  private api = inject(MasterDataService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the entries on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  /** The lists this person may read: a tab whose data the API would refuse is not offered (CON-3). */
  readonly lists = MASTER_LISTS.filter(l => !l.viewPermission || this.perm.has(l.viewPermission));
  active: MasterList = this.lists[0];

  /** Whether the list on screen may be changed by this person, with the permission its API asks for. */
  get canManage(): boolean { return this.perm.has(this.active.managePermission ?? 'lookups.manage'); }
  rows: any[] = [];
  /** The rows the search leaves; set when the list loads or the search changes, never rebuilt by a getter. */
  shown: any[] = [];
  private term = '';
  loading = true;
  /** The list could not be loaded: said as such, not as "none yet". */
  failed = '';
  saving = false;
  editing: any = null;
  private readonly fb = inject(FormBuilder);
  form: FormGroup = this.buildForm(MASTER_LISTS[0]);

  private readonly route = inject(ActivatedRoute, { optional: true });

  ngOnInit(): void {
    // ?tab=venues opens that list: the setup checklist links straight to the tab a step needs (review, UI improvement 14).
    const tab = this.route?.snapshot.queryParamMap.get('tab');
    const wanted = tab ? this.lists.find(l => l.key === tab) : undefined;
    if (wanted) { this.active = wanted; }
    this.load();
  }

  select(list: MasterList): void {
    if (list === this.active) return;
    this.active = list;
    this.term = '';
    this.load();
  }

  /** One list answer at a time: a slower answer for the list left behind showed under this one, with blank names. */
  private readonly latest = new Latest();

  load(): void {
    this.loading = true;
    this.failed = '';
    this.latest.run(this.api.list(this.active), {
      next: rows => { this.rows = rows; this.filter(); this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.filter(); this.failed = pageError(e); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get search(): string { return this.term; }
  set search(value: string) { this.term = value; this.filter(); }

  private filter(): void {
    const t = this.term.trim().toLowerCase();
    this.pg.reset();
    this.shown = !t ? this.rows : this.rows.filter(r => `${this.nameOf(r)} ${this.extras(r)}`.toLowerCase().includes(t));
  }

  get inUse(): number { return this.rows.filter(r => r.isActive !== false).length; }

  nameOf(row: any): string {
    return row[this.active.nameField];
  }

  idOf(row: any): number {
    return row[this.active.idField];
  }

  /** Extra column values for a row, in the order the list declares them. */
  extras(row: any): string {
    return this.active.fields.map(f => row[f.key]).filter(v => !!v).join(' · ');
  }

  private buildForm(list: MasterList): FormGroup {
    const controls: Record<string, any> = { name: ['', [Validators.required, Validators.maxLength(100)]], isActive: [true] };
    for (const f of list.fields) controls[f.key] = [''];
    return this.fb.group(controls);
  }

  openNew(dialog): void {
    this.editing = null;
    this.form = this.buildForm(this.active);
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  openEdit(row: any, dialog): void {
    this.editing = row;
    this.form = this.buildForm(this.active);
    const value: Record<string, any> = { name: this.nameOf(row), isActive: row.isActive !== false };
    for (const f of this.active.fields) value[f.key] = row[f.key] ?? '';
    this.form.reset(value);
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.form.getRawValue();
    const body: Record<string, any> = { [this.active.nameField]: String(v.name).trim(), isActive: !!v.isActive };
    for (const f of this.active.fields) body[f.key] = v[f.key] || null;
    if (this.editing) body[this.active.idField] = this.idOf(this.editing);

    this.saving = true;
    const request = this.editing ? this.api.update(this.active, this.idOf(this.editing), body) : this.api.create(this.active, body);
    request.subscribe({
      next: () => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Saved', this.editing ? 'Entry updated.' : 'Entry added.');
        this.load();
      },
      error: (error: any) => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please check the details.') });
      },
    });
  }

  /** Flip Active straight from the list so retiring something is one click. */
  toggle(row: any): void {
    const body: Record<string, any> = { ...row, isActive: row.isActive === false };
    this.api.update(this.active, this.idOf(row), body).subscribe({
      next: () => { this.toast.success('Saved', body['isActive'] ? 'Back in use.' : 'Retired; it no longer appears in new bookings.'); this.load(); },
      error: (error: any) => Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please try again.') }),
    });
  }

  remove(row: any): void {
    Swal.fire({
      icon: 'warning',
      titleText: `Delete "${this.nameOf(row)}"?`,
      text: 'This cannot be undone. If events already use it you will be told, and can retire it instead.',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Keep it',
      customClass: { confirmButton: 'ui-swal-danger' },
    }).then(answer => {
      if (!answer.isConfirmed) return;
      this.api.remove(this.active, this.idOf(row)).subscribe({
        next: () => { this.toast.success('Deleted', 'Entry removed.'); this.load(); },
        error: (error: any) => Swal.fire({ icon: 'info', title: 'Cannot delete', text: apiErrorText(error, 'It is still in use. Retire it instead.') }),
      });
    });
  }
}
