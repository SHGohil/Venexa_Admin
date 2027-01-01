import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { merge } from 'rxjs';
import { FunctionSheetsService, MenuItem, SheetContent, SheetDetail } from 'src/app/shared/services/function-sheets.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** Writes an event's function sheet, issues it to the team, and shows what has been issued before. */
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { mealTotals } from 'src/app/shared/utils/meal-totals';
import { isWrong, notBlank, onlyWhen, phoneDigits, recheck } from 'src/app/shared/validators/related-fields';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-function-sheet-editor',
  templateUrl: './function-sheet-editor.component.html',
  styleUrls: ['./function-sheet-editor.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FunctionSheetEditorComponent implements OnInit, HasUnsavedChanges {
  private route = inject(ActivatedRoute);
  private sheets = inject(FunctionSheetsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** R-40 / G-24: asked by the route guard and on closing or reloading the tab. */
  hasUnsavedChanges(): boolean { return this.canEdit && this.dirty; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  readonly setupStyles = ['Banquet', 'Round tables', 'Theatre', 'Classroom', 'U-shape', 'Cocktail', 'Boardroom'];

  detail: SheetDetail | null = null;
  dishes: MenuItem[] = [];
  loading = true;
  failed = '';
  saving = false;
  dirty = false;
  eventId = 0;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  readonly timings = new FormArray<FormGroup>([]);
  readonly menu = new FormArray<FormGroup>([]);
  readonly counts = new FormArray<FormGroup>([]);
  readonly form = this.fb.group({
    setupStyle: ['', Validators.maxLength(100)],
    layoutNotes: ['', Validators.maxLength(2000)],
    kitchenNotes: ['', Validators.maxLength(2000)],
    decorNotes: ['', Validators.maxLength(2000)],
    specialRequests: ['', Validators.maxLength(2000)],
    onDayContactName: ['', Validators.maxLength(100)],
    onDayContactPhone: ['', [Validators.maxLength(40), phoneDigits]],
  });

  ngOnInit(): void {
    this.eventId = Number(this.route.snapshot.paramMap.get('id'));
    this.loadDishes();
    this.load();
    // The rows too: a dish changed in a row already there was no change, so it could be left without a question, and Issue sent the old one.
    merge(this.form.valueChanges, this.timings.valueChanges, this.menu.valueChanges, this.counts.valueChanges).subscribe(() => { this.dirty = true; });
  }

  /** Try again when the sheet could not be opened: the dishes to choose from too, if they did not arrive either. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    if (!this.dishes.length) { this.loadDishes(); }
    this.load();
  }

  private loadDishes(): void {
    this.sheets.dishes().subscribe({ next: d => { this.dishes = d; this.cdr.markForCheck(); }, error: () => {} });
  }

  get canEdit(): boolean {
    return this.perm.has('functionsheets.manage');
  }

  get sections(): string[] {
    return [...new Set(this.dishes.map(d => d.category).filter((c): c is string => !!c))];
  }

  /** The guests of each meal, and how each differs from the booking (FS-05). */
  get meals(): { name: string; guests: number; warning: string }[] {
    const booked = this.detail?.booking?.guestCount;
    const meals = mealTotals(this.counts.controls.map(c => c.value));
    return meals.map(m => {
      const name = m.meal || (meals.length > 1 ? 'No meal named' : 'Total on this sheet');
      const said = meals.length > 1 ? `${m.meal || 'The rows with no meal'}: the counts add up to` : 'The counts add up to';
      return { name, guests: m.guests, warning: booked && m.guests !== booked ? `${said} ${m.guests}; the booking says ${booked}.` : '' };
    });
  }

  private load(): void {
    this.sheets.get(this.eventId).subscribe({
      next: detail => { this.show(detail); this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.failed = pageError(e, 'The booking may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  private show(detail: SheetDetail): void {
    this.detail = detail;
    const c = detail.draft;
    this.form.reset({
      setupStyle: c.setupStyle ?? '', layoutNotes: c.layoutNotes ?? '', kitchenNotes: c.kitchenNotes ?? '', decorNotes: c.decorNotes ?? '',
      specialRequests: c.specialRequests ?? '', onDayContactName: c.onDayContactName ?? '', onDayContactPhone: c.onDayContactPhone ?? '',
    }, { emitEvent: false });
    this.timings.clear(); this.menu.clear(); this.counts.clear();
    c.timings.forEach(t => this.timings.push(this.timingRow(t.label ?? '', t.time ?? '')));
    c.menu.forEach(m => this.menu.push(this.menuRow(m.section ?? '', m.item ?? '', m.notes ?? '')));
    c.counts.forEach(n => this.counts.push(this.countRow(n.meal ?? '', n.foodType ?? '', n.guests)));
    this.dirty = false;
  }

  timingRow(label = '', time = ''): FormGroup { return this.fb.group({ label: [label, Validators.maxLength(100)], time: [time, Validators.maxLength(50)] }); }
  /** A course or a note needs its dish: such a row was thrown away by Save, note and all (FS-04). A row left empty is simply not kept. */
  menuRow(section = '', item = '', notes = ''): FormGroup {
    const row = this.fb.group({
      section: [section, Validators.maxLength(100)],
      item: [item, [Validators.maxLength(200), onlyWhen(v => !!(v.section?.trim() || v.notes?.trim()), notBlank)]],
      notes: [notes, Validators.maxLength(300)],
    });
    recheck(row, ['section', 'notes'], ['item']);
    return row;
  }

  countRow(meal = '', foodType = '', guests = 0): FormGroup { return this.fb.group({ meal: [meal, Validators.maxLength(100)], foodType: [foodType, Validators.maxLength(100)], guests: [guests, [Validators.min(0), Validators.max(100000)]] }); }

  add(list: FormArray<FormGroup>, row: FormGroup): void {
    list.push(row);
    this.dirty = true;
  }

  remove(list: FormArray<FormGroup>, index: number): void {
    list.removeAt(index);
    this.dirty = true;
  }

  private content(): SheetContent {
    const v = this.form.getRawValue();
    return {
      setupStyle: v.setupStyle || null, layoutNotes: v.layoutNotes || null, kitchenNotes: v.kitchenNotes || null, decorNotes: v.decorNotes || null,
      specialRequests: v.specialRequests || null, onDayContactName: v.onDayContactName || null, onDayContactPhone: v.onDayContactPhone || null,
      timings: this.timings.controls.map(c => ({ label: c.value.label || null, time: c.value.time || null })),
      menu: this.menu.controls.map(c => ({ section: c.value.section || null, item: c.value.item || null, notes: c.value.notes || null })),
      counts: this.counts.controls.map(c => ({ meal: c.value.meal || null, foodType: c.value.foodType || null, guests: Number(c.value.guests) || 0 })),
    };
  }

  /** True when nothing on the sheet is wrong; else each field left wrong says why. */
  private allRight(): boolean {
    const parts = [this.form, this.timings, this.menu, this.counts];
    if (!parts.some(p => p.invalid)) { return true; }
    parts.forEach(p => p.markAllAsTouched());
    goToFirstMistake();
    return false;
  }

  save(after?: () => void): void {
    if (!this.allRight()) { return; }
    this.saving = true;
    this.sheets.save(this.eventId, this.content(), this.detail?.draftVersion).subscribe({
      next: detail => {
        this.saving = false;
        this.show(detail);
        this.toast.success('Saved', 'The working copy is saved. Issue it when the team should start from it.');
        this.cdr.markForCheck();
        after?.();
      },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  /**
   * What is missing from the on-the-day contact, or empty. Floor staff do not see the guest's number (GAP-20), so without this contact
   * they have nobody to call. A reminder only: a late change to the menu must not wait for a contact.
   */
  get contactGap(): string {
    const name = this.form.value.onDayContactName?.trim();
    const phone = this.form.value.onDayContactPhone?.trim();
    if (name && phone) { return ''; }
    if (phone) { return 'The on-the-day contact has no name. Floor staff will not know who they are calling.'; }
    return `${name ? 'The on-the-day contact has no phone number.' : 'No on-the-day contact is filled in.'} Floor staff will have no number to call.`;
  }

  /** Puts the reminder under the text of the open box, when the contact is not complete. */
  private remindOfContact(): void {
    if (!this.contactGap) { return; }
    const note = document.createElement('p');
    note.className = 'ui-note ui-warn';
    note.textContent = `${this.contactGap} You can still issue the sheet, or cancel and fill it in under "Notes for each team".`;
    Swal.getHtmlContainer()?.append(note);
  }

  issue(): void {
    if (!this.detail || !this.allRight()) { return; }
    const first = this.detail.issuedVersion === 0;
    const run = () => Swal.fire({
      icon: 'question',
      titleText: first ? 'Issue this sheet to the team?' : `Issue version ${this.detail!.issuedVersion + 1}?`,
      text: first ? 'The team is told, and this version is kept exactly as it is now.' : 'Say what changed since the last version, so the team knows what to look for.',
      willOpen: () => this.remindOfContact(),
      input: first ? undefined : 'text',
      inputLabel: 'What changed',
      inputPlaceholder: 'For example: main course changed, 40 more guests',
      inputAttributes: { maxlength: '500' },
      showCancelButton: true,
      confirmButtonText: 'Issue',
      inputValidator: value => (first || (value && value.trim()) ? null : 'Please say what changed.'),
    }).then(answer => {
      if (!answer.isConfirmed) { return; }
      this.saving = true;
      this.sheets.issue(this.eventId, first ? null : String(answer.value).trim(), this.detail?.draftVersion).subscribe({
        next: detail => { this.saving = false; this.show(detail); this.toast.success('Issued', `Version ${detail.issuedVersion} is out.`); this.cdr.markForCheck(); },
        error: error => { this.saving = false; this.showError(error); },
      });
    });
    // Whatever is on screen is saved first, so what is issued is what the person sees.
    if (this.dirty) { this.save(run); } else { run(); }
  }

  private showError(error: any): void {
    if (error?.status === 409 && String(error.error).startsWith('Someone else')) { this.changedMeanwhile(error.error); return; }
    const text = apiErrorText(error, 'Please check the details.');
    Swal.fire({ icon: 'error', title: 'Could not do that', text });
    this.cdr.markForCheck();
  }

  /** A colleague saved this sheet meanwhile: what is typed here stays until the person chooses theirs (FS-06, 1 Jan 2027). */
  private changedMeanwhile(why: string): void {
    this.cdr.markForCheck();
    Swal.fire({
      icon: 'warning', title: 'Changed by someone else',
      text: why + ' You can load the latest one and make your change again, or stay here to copy what you typed first.',
      showCancelButton: true, confirmButtonText: 'Load the latest', cancelButtonText: 'Stay here', focusCancel: true,
    }).then(r => { if (r.isConfirmed) { this.load(); } });
  }

  stateClass(state: string): string {
    const tone = state === 'Issued' ? 'ui-confirmed' : state === 'Needs reissue' ? 'ui-lost' : state === 'Draft' ? 'ui-tentative' : 'ui-neutral';
    return `ui-badge ${tone}`;
  }
}
