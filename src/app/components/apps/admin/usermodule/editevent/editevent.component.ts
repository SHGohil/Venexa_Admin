import { Component, ChangeDetectionStrategy, ChangeDetectorRef, ElementRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CalenderService, EditRule } from 'src/app/shared/services/calender.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { confirmedLockNote } from 'src/app/shared/utils/confirmed-booking-help';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReason, LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { BookingOwnerService, OwnerChoice } from 'src/app/shared/services/booking-owner.service';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import { ModalRef } from 'src/app/shared/services/modal.service';
import { apiErrorText, apiRefusalText } from 'src/app/shared/utils/api-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { notBefore, notBlank, recheck, wholeNumber } from 'src/app/shared/validators/related-fields';

/** How a save ended: applied to the booking, or sent for someone to approve. */
export type EventSaveResult = 'updated' | 'requested' | 'moved';

/**
 * The one booking edit dialog, used by the Calendar and the Daily Report (backlog T10). Each screen used to carry its own copy
 * of the form, and they had drifted: the Daily Report saved every booking as a single day (its end date was set to the start
 * date) and reported "Success" when a save failed, reloading the page so the edit and the API's reason were both lost.
 *
 * Put it in the body of the screen's modal: `<app-editevent [event]="item" (saved)="..." (cancelled)="modal.dismiss()">`.
 * It loads its own pick lists, keeps the booking's row version so a save over someone else's change is refused (409), shows any
 * refusal in the dialog with the API's own words and keeps what was typed, and cannot be saved twice by a double click.
 */
@Component({
  selector: 'app-editevent',
  templateUrl: './editevent.component.html',
  styleUrls: ['./editevent.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditeventComponent implements OnInit {
  /** The booking as the screen's list shows it (an EventsVM from the API). */
  @Input({ required: true }) event: any;

  /** The save went through: the screen closes the dialog and reloads. */
  @Output() saved = new EventEmitter<EventSaveResult>();

  @Output() cancelled = new EventEmitter<void>();

  form = new FormGroup({
    personName: new FormControl('', notBlank),
    guestName: new FormControl('', notBlank),
    phonenumber: new FormControl('', [Validators.required, Validators.minLength(7), Validators.maxLength(15)]),   // 7: the API's rule, and New Enquiry's
    eventDate: new FormControl('', Validators.required),
    eventEndDate: new FormControl('', notBefore('eventDate')),
    eventTypeId: new FormControl<string | null>(null, Validators.required),
    eventStatusId: new FormControl<string | null>(null, Validators.required),
    venueIds: new FormControl<number[]>([], Validators.required),
    eventTimeIds: new FormControl<number[]>([], Validators.required),
    eventFoodtypeId: new FormControl<string | null>(null),
    guestCount: new FormControl('', wholeNumber),
    budget: new FormControl(''),
    leadSourceId: new FormControl(''),
    lostReasonId: new FormControl(''),
    comment: new FormControl(''),
  });

  venues: any[] = [];
  times: any[] = [];
  types: any[] = [];
  statuses: any[] = [];
  foodTypes: any[] = [];
  leadSources: LeadSource[] = [];
  lostReasons: LostReason[] = [];

  /** The status the booking had when the dialog opened. */
  savedStatus: number | null = null;

  /**
   * What a save will do for this person (backlog T18): the API's one rule, driven by permission. Shown above the buttons before
   * the save; null until it loads (or if it cannot be loaded, when the save's own answer still says what happened).
   */
  rule: EditRule | null = null;
  protected rowVersion: string | null = null;

  /** Extending the hold changed the booking: keep its new version, so Save is not refused as someone else's change (review N-UI-4). */
  onHoldExtended(result: { holdExpiresAt: string; rowVersion?: string | null }): void {
    if (result.rowVersion) { this.rowVersion = result.rowVersion; }
    if (this.event) { this.event = { ...this.event, holdExpiresAt: result.holdExpiresAt }; }
  }

  saving = false;
  error: string | null = null;

  private calendar = inject(CalenderService);
  private hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private eventsData = inject(EventDataService);
  private reports = inject(ReportsService);
  private leadSourcesService = inject(LeadSourcesService);
  private lostReasonsService = inject(LostReasonsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private ownersService = inject(BookingOwnerService);
  perm = inject(PermissionService);

  /** People the booking can be given to (only loaded for someone who may assign bookings). */
  owners: OwnerChoice[] = [];
  newOwner: number | null = null;

  /** Saved without a date: the first day can be chosen here, and there is nothing to move yet. */
  undated = false;
  changingOwner = false;

  /** The dialog this form sits in (ModalService hands its handle over as DIALOG_DATA); null when used outside a dialog. */
  private modalRef = inject(DIALOG_DATA, { optional: true });

  /** Typed into and not saved (patching the booking in does not count; only what the person changes does). */
  get hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving && !this.readOnly; }

  ngOnInit(): void {
    recheck(this.form, ['eventDate'], ['eventEndDate']);
    // R-40 / G-24: on every screen that opens this dialog, Escape, a click outside, the cross and Cancel ask before throwing edits away
    if (this.modalRef instanceof ModalRef) this.modalRef.guard(() => this.hasUnsavedChanges);
    const e = this.event ?? {};
    const day = (value: string | null | undefined) => (value ? String(value).split('T')[0] : '');
    const ids = (csv: string | null | undefined) => (csv ?? '').split(',').map(v => parseInt(v, 10)).filter(v => !isNaN(v));
    const text = (value: unknown) => (value != null ? String(value) : '');

    this.savedStatus = e.eventStatusId != null ? Number(e.eventStatusId) : null;
    this.rowVersion = e.rowVersion ?? null;
    this.form.patchValue({
      personName: e.personName ?? '',
      guestName: e.guestName ?? '',
      phonenumber: e.phonenumber ?? '',
      eventDate: day(e.eventDate),
      eventEndDate: day(e.eventEndDate) || day(e.eventDate),
      eventTypeId: e.eventType?.eventTypeId != null ? text(e.eventType.eventTypeId) : null,
      eventStatusId: e.eventStatusId != null ? text(e.eventStatusId) : null,
      venueIds: ids(e.venueIds),
      eventTimeIds: (e.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId).filter((v: any) => v != null),
      eventFoodtypeId: e.eventFoodTypeId != null ? text(e.eventFoodTypeId) : null,
      guestCount: text(e.guestCount),
      budget: text(e.budget),
      leadSourceId: text(e.leadSourceId),
      lostReasonId: text(e.lostReasonId),
      comment: (e.comment ?? '').trim(),
    });
    // The first day is shown but not changed here, as on both screens before; the last day can be (multi-day bookings).
    // An enquiry saved without a date is given one here: Move booking needs a date to move from (review N-UI-1).
    this.undated = !day(e.eventDate);
    if (!this.undated) this.form.controls.eventDate.disable({ emitEvent: false });
    this.applyStatusRules();
    this.form.controls.eventStatusId.valueChanges.subscribe(() => this.applyStatusRules());
    if (this.confirmed) this.lockConfirmedFields();
    this.lockIfReadOnly();

    // The pick lists: one failing leaves that list empty rather than the whole dialog broken.
    const safe = (source: Observable<any>) => source.pipe(catchError(() => of([])));
    forkJoin({
      venues: safe(this.eventsData.getvenue()),
      times: safe(this.eventsData.getTime(e.eventDate, e.venueIds)),
      types: safe(this.eventsData.gettype()),
      statuses: safe(this.reports.getEventStatus()),
      foodTypes: safe(this.eventsData.getfoodtypes()),
      leadSources: safe(this.leadSourcesService.list()),
      lostReasons: safe(this.lostReasonsService.list()),
    }).subscribe(lists => {
      this.venues = lists.venues;
      this.times = lists.times;
      this.types = lists.types;
      this.statuses = lists.statuses;
      this.foodTypes = lists.foodTypes;
      this.leadSources = lists.leadSources;
      this.lostReasons = lists.lostReasons;
      this.cdr.markForCheck();
    });

    if (e.eventsId) {
      // A booking the API will not show this person (someone else's, for a role that sees only its own; or deleted) answers 404:
      // the dialog stayed open for editing and the save then failed with "Event not found". It now locks, and says why.
      this.calendar.editRule(e.eventsId).pipe(catchError((error: HttpErrorResponse) => of(error?.status === 404 ? EditeventComponent.cannotSee : null))).subscribe(rule => {
        this.rule = rule;
        this.lockIfReadOnly();
        this.lockExecutive();
        this.cdr.markForCheck();
      });
    }

    if (this.perm.has('events.assign')) {
      this.ownersService.owners().pipe(catchError(() => of([] as OwnerChoice[]))).subscribe(list => {
        this.owners = list.filter(o => o.userId !== e.ownerUserId);
        this.cdr.markForCheck();
      });
    }
  }

  /** The edit rule of a booking the API answers "not found" for. */
  static readonly cannotSee: EditRule = {
    canEdit: false, needsApproval: false, hasPendingRequest: false, pendingRequestBy: null, pendingSince: null,
    message: 'You cannot change this booking: it belongs to someone else, or it no longer exists.',
  };

  /** The status chosen in the form (0 Open, 1 Tentative, 2 Confirmed, 3 Lost). */
  get status(): number | null {
    const value = this.form.controls.eventStatusId.value;
    return value != null && value !== '' ? Number(value) : null;
  }

  /** The booking was confirmed when the dialog opened. */
  get confirmed(): boolean { return this.savedStatus === 2; }

  /**
   * Nothing can be changed here: the API's edit rule says so (no edit permission, or a move of it waits for approval). A confirmed
   * booking is no longer read-only (GAP-01, owner's decision D1, 22 Dec 2026): its details can be corrected, saved directly or sent
   * for approval by the same rule as any booking; only the fields `lockConfirmedFields` names stay locked.
   */
  get readOnly(): boolean {
    return this.rule?.canEdit === false;
  }

  /**
   * A confirmed booking's days, halls and slots change only with Move, which takes the run of show, tasks and payment plan along and
   * shows what the new halls cost (the API refuses new days here; halls and slots are the owner's choice, D1). Its status is changed by
   * Cancel booking, which settles the money. The first day is locked for every dated booking already.
   */
  private lockConfirmedFields(): void {
    const c = this.form.controls;
    for (const control of [c.eventEndDate, c.eventStatusId, c.venueIds, c.eventTimeIds]) control.disable({ emitEvent: false });
  }

  /** Moving is offered to anyone who may change bookings: directly, or by asking for approval (GAP-03). */
  get canMove(): boolean { return this.perm.has('events.edit.direct') || this.perm.has('events.edit.request'); }

  /** Why the first day (and on a confirmed booking the halls and slots) is locked and what to use instead, in this person's words. */
  get moveHelp(): string {
    const what = this.confirmed ? 'To change its dates, halls or slots' : 'The first day is not changed in this form. To change it';
    return this.perm.has('events.edit.direct') ? `${what}, move the booking:` : `${what}, ask for a move; it goes for approval:`;
  }

  /** Above the form of a confirmed booking: what is locked there and why (GAP-01). */
  get confirmedNote(): string { return confirmedLockNote(this.perm); }

  /** A booking that cannot be changed here shows its fields locked: they could be typed in, and Save then did nothing. */
  private lockIfReadOnly(): void {
    if (this.readOnly) { this.form.disable({ emitEvent: false }); }
  }

  /**
   * An approval never changes the executive (the API leaves it out), so someone whose edits wait for approval cannot ask for it
   * here: the reviewer approved Priya to Karan and the booking kept Priya (CHG-01, 1 Jan 2027).
   */
  private lockExecutive(): void {
    if (!this.needsApproval) return;
    const executive = this.form.controls.personName;
    executive.setValue(this.event?.personName ?? '', { emitEvent: false });   // the rule arrives after the form opens
    executive.disable({ emitEvent: false });
  }

  get executiveHelp(): string {
    return this.perm.has('events.assign')
      ? 'This cannot be sent for approval. To change it, use Change owner above.'
      : 'This cannot be sent for approval. To change it, ask someone who can change the owner of a booking.';
  }

  /** The save will be filed for approval rather than applied. */
  get needsApproval(): boolean {
    return this.rule?.needsApproval === true;
  }

  /** Say what the save will do when it is not simply "saved": it waits for approval, or a request is already waiting. */
  get showRule(): boolean {
    return !!this.rule && !this.readOnly && (this.rule.needsApproval || this.rule.hasPendingRequest);
  }

  /** Food type is needed for a confirmed booking, a lost reason when it becomes lost. */
  private applyStatusRules(): void {
    const food = this.form.controls.eventFoodtypeId;
    const lost = this.form.controls.lostReasonId;
    food.setValidators(this.status === 2 ? Validators.required : null);
    lost.setValidators(this.status === 3 && this.savedStatus !== 3 ? Validators.required : null);
    food.updateValueAndValidity({ emitEvent: false });
    lost.updateValueAndValidity({ emitEvent: false });
    // An undated enquiry may stay undated while Open or Lost; a hold or a confirmed booking needs its day.
    if (this.undated) {
      const date = this.form.controls.eventDate;
      date.setValidators(this.status === 1 || this.status === 2 ? Validators.required : null);
      date.updateValueAndValidity({ emitEvent: false });
    }
  }

  onPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleaned = input.value.replace(/[^0-9+]/g, '');
    if (cleaned !== input.value) this.form.controls.phonenumber.setValue(cleaned);
  }

  save(): void {
    if (this.saving || this.readOnly) return;
    this.error = null;
    // An Open enquiry can be saved as it is (the Daily Report used to refuse it without saying why).
    if (this.form.invalid || this.status == null) {
      this.form.markAllAsTouched();
      this.cdr.markForCheck();
      // Save is in the dialog's footer, outside the form, so nothing showed where the mistake was: go to the first one.
      goToFirstMistake(this.hostRef.nativeElement);
      return;
    }

    const v = this.form.getRawValue();
    const number = (value: string | null) => (value != null && value !== '' ? Number(value) : null);
    const payload: any = {
      eventsId: this.event.eventsId,
      rowVersion: this.rowVersion,
      // No date is sent as null: '' was refused, so an undated enquiry could never be saved (review N-UI-1).
      eventDate: v.eventDate || null,
      // The last day is sent as it is: the Daily Report used to send the first day here, cutting every multi-day booking to one.
      eventEndDate: v.eventEndDate || v.eventDate || null,
      personName: v.personName?.trim(),
      guestName: v.guestName?.trim(),
      phonenumber: v.phonenumber?.trim(),
      venueIds: (v.venueIds ?? []).join(','),
      eventTypeId: number(v.eventTypeId),
      eventTimeIds: (v.eventTimeIds ?? []).join(','),
      eventStatusId: this.status,
      eventFoodtypeId: number(v.eventFoodtypeId),
      comment: v.comment?.trim() ? v.comment.trim() : ' ',
      // A blank alone means "unchanged" to the API; what the person emptied is named in `clear` (GAP-14).
      guestCount: v.guestCount ? parseInt(v.guestCount, 10) : null,
      budget: number(v.budget),
      leadSourceId: number(v.leadSourceId),
      lostReasonId: number(v.lostReasonId),
      isStatusgivenbyuser: this.status !== 1,
      clear: this.emptied(),
    };

    // One path for every booking: the API decides from the person's permissions whether the change applies or waits for approval
    // (a Lost booking used to be sent for approval by the screen itself, even an admin's), and its answer says which happened.
    this.saving = true;
    this.calendar.updateEvent(payload).subscribe({
      next: outcome => {
        this.saving = false;
        const requested = outcome?.pendingApproval === true;
        if (requested) this.toast.success('Sent for approval', outcome?.message ?? 'The change waits for someone to approve it.');
        else this.toast.success('Saved', 'The booking was updated.');
        this.saved.emit(requested ? 'requested' : 'updated');
      },
      error: (response: HttpErrorResponse) => {
        // Shown here, with the API's own reason; the dialog stays open with everything that was typed.
        this.saving = false;
        this.showRefusal(response);
      },
    });
  }

  /**
   * The reason is at the end of the form, which is longer than the screen, while Save is always in view: without scrolling to it a
   * refused save looked as if nothing had happened.
   */
  private showRefusal(response: HttpErrorResponse): void {
    this.error = EditeventComponent.reason(response);
    this.cdr.markForCheck();
    setTimeout(() => this.hostRef.nativeElement.querySelector<HTMLElement>('.ee-error')?.scrollIntoView({ block: 'nearest' }));
  }

  /**
   * The details the booking had when the dialog opened and that are now blank, for the API to remove (GAP-14): emptying a wrong
   * budget saved, and the old one came back. One that was blank already is not named: the screen may not have been given its value.
   */
  private emptied(): string[] {
    const blank = (value: unknown) => value == null || value === '';
    return (['guestCount', 'budget', 'leadSourceId'] as const)
      .filter(field => !blank(this.event?.[field]) && blank(this.form.controls[field].value));
  }

  /**
   * Gives the booking to someone else straight away (their open follow-ups move with it). It changes the booking, so the dialog
   * closes and the screen reloads, as after a save: editing on from the old copy would be refused as someone else's change.
   */
  changeOwner(): void {
    if (this.newOwner == null || this.changingOwner) return;
    const to = this.owners.find(o => o.userId === Number(this.newOwner));
    this.changingOwner = true;
    this.error = null;
    this.ownersService.changeOwner(this.event.eventsId, Number(this.newOwner)).subscribe({
      next: () => {
        this.changingOwner = false;
        this.toast.success('Owner changed', `The booking now belongs to ${to?.userName ?? 'them'}.`);
        this.saved.emit('updated');
      },
      error: (response: HttpErrorResponse) => {
        this.changingOwner = false;
        this.showRefusal(response);
      },
    });
  }

  /** The API's reason in words: a plain-text refusal as it is, a validation or problem response summarised. */
  static reason(response: HttpErrorResponse): string {
    const said = apiRefusalText(response);
    if (said) return said;
    if (response.status === 409) return 'Someone else changed this booking while you were editing it. Close it, open it again and redo your change.';
    if (response.status === 403) return 'You are not allowed to make this change.';
    if (response.status === 404) return 'This booking no longer exists, or you can no longer see it.';
    return apiErrorText(response, 'The booking was not saved. Please try again.');
  }
}
