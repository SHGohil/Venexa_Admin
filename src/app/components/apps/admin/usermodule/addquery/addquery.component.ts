import { formatDate } from '@angular/common';
import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';
import { CustomerRow, CustomersService } from 'src/app/shared/services/customers.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { FOLLOW_UP_TYPES, FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { BookedSlot, EventDataService } from 'src/app/shared/services/event-data.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import Swal from 'sweetalert2';
import { BookingOwnerService, OwnerChoice } from 'src/app/shared/services/booking-owner.service';
import { readStoredUser } from 'src/app/shared/services/auth-token';
import { HasUnsavedChanges, confirmDiscard, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { apiErrorText, apiRefusalText } from 'src/app/shared/utils/api-error';
import { keepQuiet, pageError } from 'src/app/shared/utils/page-error';
import { isWrong, notBlank, notPast, wholeNumber } from 'src/app/shared/validators/related-fields';

/** The pick lists the form asks the server for, as the "could not be loaded" panel names them. */
const PICK_LISTS = { venues: 'venues', slots: 'times of event', types: 'types of event', owners: 'owners', sources: 'lead sources' };
type PickList = keyof typeof PICK_LISTS;

@Component({
    selector: 'app-addquery',
    templateUrl: './addquery.component.html',
    styleUrls: ['./addquery.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AddqueryComponent implements OnInit, HasUnsavedChanges {
  router = inject(Router);
  private fb = inject(FormBuilder);
  private service = inject(EventDataService);
  private toast = inject(ToastService);

  venueData$:any;
  typedata: any[];
  timedata: any;
  form: any;
  isAllVenueSelected:boolean=false;
  selectedVenueIds: number[] = [];
  venueIdsString: any;
  eventDate: any;
  timeIdesString: string;
  selectedTimeIds:  number[] = [];
  loginid: any;

  /** Lead sources for the "How did they hear of us?" list. */
  leadSources: LeadSource[] = [];
  /** The existing customer whose phone number is typed in, once found. */
  knownCustomer: CustomerRow | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private readonly customers = inject(CustomersService);
  private readonly followUps = inject(FollowUpsService);
  /** The kinds of contact offered for the first follow-up. */
  readonly followUpTypes = FOLLOW_UP_TYPES;
  readonly wrong = isWrong;
  /** Today as yyyy-mm-dd, the earliest day a follow-up can be planned for. */
  readonly todayIso = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  private readonly leadSourcesService = inject(LeadSourcesService);
  public readonly perm = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private ownersService = inject(BookingOwnerService);
  private readonly billing = inject(BillingService);

  /**
   * The enquiry just saved, with what usually comes next: open it, quote it, or log another. Saving only cleared the form, and the
   * new booking had to be looked up again to do anything with it (review, UI improvement 2). Cleared by Add another or the next save.
   */
  lastSaved: { eventsId: number; guestName: string; listedUnder: 'Enquiries' | 'History' } | null = null;
  creatingQuote = false;

  /**
   * Where the Daily Report lists an Open enquiry: under History once its last day is before today, otherwise under Enquiries
   * (one with no date yet included, GAP-12).
   */
  static listedUnder(date: string | null | undefined, endDate: string | null | undefined, todayIso: string): 'Enquiries' | 'History' {
    const last = endDate || date;
    return last && String(last).slice(0, 10) < todayIso ? 'History' : 'Enquiries';
  }

  /**
   * The line shown once an enquiry is saved: its booking number, and where to find it again for those who can open the Daily
   * Report. "Priya Shah is booking 4" read as if the guest were booking four of something.
   */
  get savedText(): string {
    const s = this.lastSaved;
    if (!s) { return ''; }
    const name = s.guestName?.trim();
    const where = this.perm.has('reports.view') && this.perm.has('events.view') ? ` You'll find it under Daily report › ${s.listedUnder}.` : '';
    return `${name ? `${name}'s enquiry` : 'The enquiry'} is booking no. ${s.eventsId}.${where}`;
  }

  addAnother(): void {
    this.lastSaved = null;
    setTimeout(() => document.getElementById('phonenumber')?.focus());
  }

  /** An empty draft quote for the enquiry just saved, opened in the quote editor. */
  quoteSaved(): void {
    if (!this.lastSaved || this.creatingQuote) { return; }
    this.creatingQuote = true;
    this.billing.createQuote({ eventsId: this.lastSaved.eventsId, lines: [] }).subscribe({
      next: detail => {
        this.creatingQuote = false;
        this.toast.success('Draft created', detail.number);
        this.router.navigate(['/quotes'], { queryParams: { open: detail.quoteId } });
      },
      error: () => { this.creatingQuote = false; },   // the reason is shown by the global error dialog
    });
  }

  /** For someone who may assign bookings: who the new enquiry belongs to (left empty, it is theirs). */
  owners: OwnerChoice[] = [];
  private readonly phoneTyped$ = new Subject<string>();

  /** The signed-in person's name: the attending executive unless someone else is chosen (it is nearly always them). */
  private readonly ownName = this.signedInName();
  /** What the executive field was last filled with by the page itself, so a name the person typed is never overwritten. */
  private autoExecutive = this.ownName;

  /** "More details" (guests, budget, source, follow-up, comment) is shut until wanted. */
  moreOpen = false;

  /** The chosen days, one row per hall with its slots and the days each is booked on (none: free). */
  availability: { venueId: number; venueName: string; slots: { id: number; name: string; booked: string[] }[] }[] = [];
  /** Every slot in use, or null until the list has loaded; `timedata` is the same list with the booked ones marked. */
  private slots: any[] | null = null;
  /** What is booked on the chosen days, or null while that is not known. */
  private booked: BookedSlot[] | null = null;
  /** What is booked could not be asked; the reason when the API gave one (too many days). */
  private checkFailed = false;
  availReason = '';
  private readonly days$ = new Subject<void>();


  constructor()
  {
    // A login saved by an older build may have no `userdata`: read it without throwing (the screen used to fail to open).
    const signedIn = readStoredUser()?.userdata;
    this.loginid = signedIn?.userId ?? null;
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      "eventsId":[''],
      "eventDate":['',],
      "eventEndDate":[''],
      "personName":[this.ownName,notBlank],
      "guestName":['',notBlank],
      "phonenumber":['',Validators.required],
      "venueIds":['',],
      "eventTypeId":['',],
      "eventTimeIds":['',],
      "createdBy":[''],
      "createdDate":[''],
      "comment":[''],
      "guestCount":['', [Validators.min(1), Validators.max(100000), wholeNumber]],
      "budget":['', [Validators.min(0)]],
      "leadSourceId":[''],
      "followUpDate":['', notPast],
      "followUpType":['call'],
      "messageOptIn":[false],
      "ownerUserId":[null],
    })
    // Recognise a returning customer while the phone number is typed (once it looks complete), and one whose record this
    // form was opened from: before the number is filled in below, or that look-up is lost.
    if (this.perm.has('customers.view')) {
      this.phoneTyped$.pipe(
        // The same number is looked up again: after a save it is often the same guest asking for a second date (ENQ-05).
        switchMap(phone => phone.length >= 7 ? timer(400).pipe(switchMap(() => this.customers.byPhone(phone))) : of(null)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(customer => this.knownCustomer = customer);
    }

    this.watchDays();
    this.gettype();
    this.getvenues();
    this.prefillFromCalendar();
    this.getslots();
    this.days$.next();

    if (this.perm.has('events.assign')) { this.getowners(); }
    if (this.perm.has('lookups.view')) { this.getleadsources(); }
  }

  /**
   * A day (and venue) chosen on the Calendar: `?date=yyyy-mm-dd&venue=id`. It only fills the form; which slots are free there is
   * still asked of the server (watchDays), as for a date typed by hand.
   */
  private prefillFromCalendar(): void {
    const q = this.route.snapshot.queryParamMap;
    const date = q.get('date');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.form.controls.eventDate.setValue(date);
      this.eventDate = date;
    }
    // From a customer's record ("New enquiry for this customer", review UI improvement 8): their name and number.
    const phone = (q.get('phone') ?? '').replace(/[^\d+]/g, '').slice(0, 15);
    if (phone) { this.form.controls.phonenumber.setValue(phone); this.phoneTyped$.next(phone.replace(/\D/g, '')); }
    const name = (q.get('name') ?? '').trim().slice(0, 200);
    if (name) { this.form.controls.guestName.setValue(name); }
    const venue = Number(q.get('venue'));
    if (Number.isInteger(venue) && venue > 0) {
      this.selectedVenueIds = [venue];
      this.venueIdsString = String(venue);
      this.form.controls.venueIds.setValue([venue]);
    }
  }

  /** Fills the guest name from the customer found by phone. */
  useKnownCustomer() {
    if (this.knownCustomer) {
      this.form.controls.guestName.setValue(this.knownCustomer.name);
    }
  }

  getValue(value:any, switchBox?: HTMLInputElement){
     this.allVenuesNeedsDate = false;
     if(this.form.controls.eventDate.value){
      this.isAllVenueSelected= value;
      if(this.isAllVenueSelected){
        // patchValue only updates the reactive form control (and, through
        // that, what the ng-select box displays) - it doesn't fire
        // ng-select's own (change) event, so onSelect() is called
        // explicitly right after to keep selectedVenueIds/venueIdsString
        // (used by post()) in sync with what's now actually selected.
        const allVenues = this.venueData$ || [];
        this.form.controls.venueIds.patchValue(allVenues.map((v: any) => v.venueId));
        this.onSelect(allVenues);
       }
       else{
        this.form.controls.venueIds.patchValue([]);
        this.selectedVenueIds = [];
        this.venueIdsString = '';
        this.showBooked();
       }

     }
     else{
      // No date yet: the switch stays off (it showed "on" while nothing was chosen) and the page says why.
      this.isAllVenueSelected = false;
      if (switchBox) { switchBox.checked = false; }
      this.allVenuesNeedsDate = true;
      this.form.controls.eventDate.markAsTouched();
     }
  }

  /** "All venues" was switched on before a date was chosen. */
  allVenuesNeedsDate = false;



  onPhoneNumberInput(event: any) {
    const input = event.target;
    let value = input.value;
    // Remove non-digit characters
    value = value.replace(/\D/g, '');
    // Limit the input to 15 digits
    if (value.length > 15) {
        value = value.slice(0, 15);
    }
    // Update the input value
    input.value = value;
    // Update the form control value
    this.form.get('phonenumber').setValue(value, { emitEvent: false });
    this.phoneTyped$.next(value);
}

/**
 * The lists that could not be loaded, and those being asked for. They were left empty without a word once the error box was closed, so
 * a hall list that failed to load read as "there are no halls" (GAP-26).
 */
private readonly failedLists = new Set<PickList>();
private readonly loadingLists = new Set<PickList>();
/** Why the last of them failed. */
listsReason = '';

/** The missing lists in words ("venues and types of event"), or empty when every list has loaded. */
get missingLists(): string {
  const names = (Object.keys(PICK_LISTS) as PickList[]).filter(l => this.failedLists.has(l)).map(l => PICK_LISTS[l]);
  return this.inWords(names);
}

/** "A", "A and B", "A, B and C". */
private inWords(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
}

/** True while a missing list is being asked for again. */
get retrying(): boolean { return [...this.failedLists].some(l => this.loadingLists.has(l)); }

/** Asks again for the missing lists only. What was typed stays, and the halls are checked again if a date is already chosen. */
retryLists(): void {
  const ask: Record<PickList, () => void> = {
    venues: () => this.getvenues(), slots: () => this.getslots(), types: () => this.gettype(),
    owners: () => this.getowners(), sources: () => this.getleadsources(),
  };
  [...this.failedLists].forEach(l => ask[l]());
  if (this.checkFailed) { this.days$.next(); }
}

/** Loads one list and remembers whether it failed. */
private loadList(list: PickList, answer: Observable<any>, use: (rows: any) => void): void {
  this.loadingLists.add(list);
  answer.subscribe({
    next: rows => { this.loadingLists.delete(list); this.failedLists.delete(list); use(rows); },
    error: e => { this.loadingLists.delete(list); this.failedLists.add(list); this.listsReason = pageError(e); this.showBooked(); },
  });
}

getvenues(){
  this.loadList('venues', this.service.getvenue(), rows => {
    this.venueData$ = rows;
    // "All venues" switched on while there were none to choose: choose them now, or the switch says "all" with nothing chosen.
    if (this.isAllVenueSelected && !this.selectedVenueIds.length) { this.getValue(true); }
    this.showBooked();
  });
}

gettype(){
  this.loadList('types', this.service.gettype(), rows => this.typedata = rows);
}

private getowners(): void {
  this.loadList('owners', this.ownersService.owners(), rows => this.owners = rows);
}

private getleadsources(): void {
  this.loadList('sources', this.leadSourcesService.list(), rows => this.leadSources = rows);
}

private getslots(): void {
  this.loadList('slots', this.service.geteventtype(), rows => { this.slots = (rows ?? []).filter((t: any) => t.isActive !== false); this.showBooked(); });
}

/** Save was pressed with something missing, and neither a save nor a cleared form came after. */
private saveRefused = false;

/** What is missing, said beside the Save button once it was pressed: only what still is, so it goes as the fields are filled in (ENQ-04). */
get missingNote(): string | null {
  const missing = this.saveRefused ? this.missing() : [];
  return missing.length ? `Please add ${missing.join(', ')}.` : null;
}

/** What the slot list says under it: which slots are offered, or that none is free. */
slotsNote = 'Choose the date and the venue to see which slots are free.';

/**
 * The times the person chose. An enquiry holds the same times for all its halls, so one that is booked at any chosen hall is left out of
 * `selectedTimeIds`, and `removedNote` says so; it is back as soon as the hall or the day is changed to one where it is free (ENQ-01).
 */
private wantedTimeIds: number[] = [];
/** "Dinner removed: Grand Ballroom is already booked on this date. …", or empty while every chosen time is kept. */
removedNote = '';

/**
 * The first and the last day to check, or null without a date. A last day before the first is a mistake still to be put right, and while
 * "2027" is being typed the year reads 0002, 0020 and 0202: neither is asked about.
 */
get days(): { first: string; last: string } | null {
  const c = this.form?.controls;
  const first = String(c?.eventDate.value || ''), last = String(c?.eventEndDate?.value || '');
  return first >= '1000' ? { first, last: last > first ? last : first } : null;
}
get severalDays(): boolean { return !!this.days && this.days.last > this.days.first; }

/** idle: no date yet; error: what is booked, or a list it is shown with, could not be loaded. */
get availState(): 'idle' | 'loading' | 'ready' | 'error' {
  if (!this.days) { return 'idle'; }
  if (this.checkFailed || this.failedLists.has('venues') || this.failedLists.has('slots')) { return 'error'; }
  return this.booked && this.venueData$ && this.slots ? 'ready' : 'loading';
}
/** What is booked on the chosen days is being asked. */
private get checking(): boolean { return !!this.days && !this.booked && !this.checkFailed; }

/**
 * Asks what is booked each time the first or the last day changes: one answer for every hall and every day of the event, used by the
 * panel and the slot list alike, so the two can never disagree. Only the first day was asked about, and a hall booked on the second was
 * offered as free (ENQ-02). A newer day cancels an older question; when it fails, nothing is shown as free or as booked.
 */
private watchDays(): void {
  this.days$.pipe(
    switchMap(() => {
      this.booked = null;
      this.checkFailed = false;
      this.availReason = '';
      this.showBooked();   // what was booked on the earlier day says nothing about this one
      return this.days ? this.askBooked(this.days) : of(null);
    }),
    takeUntilDestroyed(this.destroyRef),
  ).subscribe(booked => {
    this.booked = booked;
    this.checkFailed = !booked && !!this.days;
    this.showBooked();
    if (this.saveWaits) {
      this.saveWaits = false;
      if (!this.removedNote) { this.post(this.form.value); }   // else the message is read first, and Save pressed again
    }
  });
}

private askBooked(days: { first: string; last: string }): Observable<BookedSlot[] | null> {
  return this.service.bookedSlots(days.first, days.last).pipe(catchError(e => {
    keepQuiet(e);   // the panel and the note under the slots say it
    this.availReason = apiRefusalText(e) ?? '';
    return of(null);
  }));
}

/** The days a slot is booked on at one of these halls. */
private daysBooked(slotId: number, venueIds: number[]): string[] {
  const days = (this.booked ?? []).filter(b => b.eventTimeId === slotId && venueIds.includes(b.venueId)).flatMap(b => b.days);
  return [...new Set(days)].sort();
}

/** "21 Jan", "20 Jan, 21 Jan", "20 Jan, 21 Jan, 22 Jan and 4 more days". */
dayList(days: string[]): string {
  const more = days.length - 3;
  return days.slice(0, 3).map(d => formatDate(d, 'dd MMM', 'en-US')).join(', ') + (more > 0 ? ` and ${more} more ${more === 1 ? 'day' : 'days'}` : '');
}

/** For an event of several days: on which of them each slot of a hall is booked. */
bookedDays(row: { slots: { name: string; booked: string[] }[] }): string {
  return this.severalDays ? row.slots.filter(s => s.booked.length).map(s => `${s.name} is booked on ${this.dayList(s.booked)}.`).join(' ') : '';
}

/**
 * Puts what is booked into the panel and into the slot list (T38): every slot is listed, and one that is booked at a chosen hall on any of
 * the days is marked "(booked)" and cannot be picked. A slot picked earlier that is booked there is taken off the selection, and the page
 * says which one, for which hall: it was dropped without a word (ENQ-01).
 */
private showBooked(): void {
  const halls = ((this.venueData$ ?? []) as any[]).filter(v => v.isActive !== false);
  const slots = this.slots ?? [];
  this.availability = this.booked ? halls.map(v => ({
    venueId: v.venueId,
    venueName: v.venueName,
    slots: slots.map(t => ({ id: t.eventTimeId, name: t.eventTimeName, booked: this.daysBooked(t.eventTimeId, [v.venueId]) })),
  })) : [];

  const taken = new Set(slots.map(t => t.eventTimeId).filter(id => this.daysBooked(id, this.selectedVenueIds).length));
  this.timedata = slots.map(t => taken.has(t.eventTimeId) ? { ...t, eventTimeName: `${t.eventTimeName} (booked)`, disabled: true } : t);
  this.selectedTimeIds = this.wantedTimeIds.filter(id => !taken.has(id));
  this.timeIdesString = this.selectedTimeIds.join(',');
  const times = this.form.controls.eventTimeIds;
  if (String(times.value ?? '') !== this.timeIdesString) { times.setValue(this.selectedTimeIds); }
  this.removedNote = this.removedText(this.wantedTimeIds.filter(id => taken.has(id)));

  if (!this.days || !this.selectedVenueIds.length) {
    this.slotsNote = 'Choose the date and the venue to see which slots are free.';
  } else if (this.availState === 'error') {
    this.slotsNote = this.availReason || 'Could not check which slots are free on that date. Check the Calendar before promising one.';
  } else if (this.availState === 'loading') {
    this.slotsNote = 'Checking which slots are free…';
  } else if (taken.size === slots.length) {
    this.slotsNote = `Nothing is free on ${this.severalDays ? 'all of these days' : 'that date'} at the chosen venues. Choose another date or venue.`;
  } else {
    this.slotsNote = `Slots already booked on ${this.severalDays ? 'any of these days' : 'that date'} at these venues are marked and cannot be picked.`;
  }
}

/** Which times were taken off, and at which hall (and on which day) each is booked. */
private removedText(slotIds: number[]): string {
  if (!slotIds.length) { return ''; }
  const named = (list: any[] | null, key: string, id: number) => (list ?? []).find(x => x[key] === id);
  const removed = slotIds.map(slotId => {
    const halls = this.selectedVenueIds
      .map(id => ({ name: named(this.venueData$, 'venueId', id)?.venueName ?? 'A chosen hall', days: this.daysBooked(slotId, [id]) }))
      .filter(hall => hall.days.length);
    const why = this.severalDays
      ? halls.map((hall, i) => `${hall.name} ${i ? '' : 'is already booked '}on ${this.dayList(hall.days)}`).join('; ')
      : `${this.inWords(halls.map(hall => hall.name))} ${halls.length > 1 ? 'are' : 'is'} already booked on this date`;
    return `${named(this.slots, 'eventTimeId', slotId).eventTimeName} removed: ${why}.`;
  });
  return `${removed.join(' ')} Change the hall or the time, or save without ${slotIds.length > 1 ? 'them' : 'it'}.`;
}

private chooseTimes(ids: number[]): void {
  this.wantedTimeIds = ids;
  this.showBooked();
}

/** The cursor is in the date box. */
typingDate = false;

/**
 * The event date is before today: usually a wrong year, and the enquiry then went straight to History without a word (GAP-17). Only a
 * warning, as an old booking may be entered on purpose. While "2027" is being typed the box reads 0002, 0020 and 0202: those wait.
 */
get datePassed(): boolean {
  const date = String(this.form?.controls.eventDate.value || '').slice(0, 10);
  return !!date && date < this.todayIso && !(this.typingDate && date < '1000');
}

onDateChange(value: any) {
  this.eventDate = value;
  this.days$.next();
}

onLastDayChange(): void { this.days$.next(); }

/** The name of the person signed in: from the sign-in answer, else from the permissions the API last sent. */
private signedInName(): string {
  try {
    const user = JSON.parse(localStorage.getItem('user') ?? 'null');
    const name = user?.userdata?.userName ?? user?.userdata?.name;
    if (name) { return String(name); }
    const me = JSON.parse(localStorage.getItem('permissions') ?? 'null');
    return me?.userName ? String(me.userName) : '';
  } catch {
    return '';
  }
}

/** True when this hall and slot are both chosen on the form. */
isPicked(venueId: number, slotId: number): boolean {
  return this.selectedVenueIds.includes(venueId) && this.selectedTimeIds.includes(slotId);
}

/**
 * A free slot clicked in the availability panel: the hall is added to the venue list and the slot toggled, exactly as if they had
 * been picked in the two lists. A slot that is not free at every chosen hall is then dropped, with a message (showBooked).
 */
pickSlot(venueId: number, slotId: number): void {
  if (!this.selectedVenueIds.includes(venueId)) {
    this.selectedVenueIds = [...this.selectedVenueIds, venueId];
    this.venueIdsString = this.selectedVenueIds.join(',');
    this.form.controls.venueIds.setValue(this.selectedVenueIds);
    this.matchAllVenues();
  }
  this.chooseTimes(this.selectedTimeIds.includes(slotId)
    ? this.selectedTimeIds.filter(id => id !== slotId)
    : [...this.selectedTimeIds, slotId]);
}

/** Names of the chosen halls and slots, for the summary beside the form. */
get pickedVenueNames(): string {
  return ((this.venueData$ ?? []) as any[]).filter(v => this.selectedVenueIds.includes(v.venueId)).map(v => v.venueName).join(', ');
}
get pickedSlotNames(): string {
  return ((this.timedata ?? []) as any[]).filter(t => this.selectedTimeIds.includes(t.eventTimeId)).map(t => t.eventTimeName).join(', ');
}
/** Who the enquiry is handled by, as the summary shows it. */
get ownerLabel(): string {
  return (this.form?.controls.personName.value ?? '').trim();
}
/** How many of the optional details are filled, shown on the shut "More details" row. */
get moreFilled(): number {
  const c = this.form?.controls;
  if (!c) { return 0; }
  return [c.guestCount.value, c.budget.value, c.leadSourceId.value, c.followUpDate.value, c.comment.value, c.messageOptIn.value]
    .filter(v => v !== '' && v !== null && v !== undefined && v !== false).length;
}

/** What the API would refuse right now, in the words used beside Save; also shown live in the summary. */
get stillNeeded(): string[] {
  return this.form ? this.missing() : [];
}

private missing(): string[] {
  const c = this.form.controls;
  const missing: string[] = [];
  if (c.phonenumber.invalid) { missing.push(c.phonenumber.errors?.required ? 'phone number' : 'a phone number of 7 to 15 digits'); }
  if (c.guestName.invalid) { missing.push('guest name'); }
  if (c.personName.invalid) { missing.push('attending sales executive'); }
  if (!this.venueIdsString) { missing.push('at least one venue'); }
  if (c.guestCount.invalid) { missing.push('a whole guest count of at least 1'); }
  if (c.budget.invalid) { missing.push('a budget of 0 or more'); }
  if (c.eventDate.value && c.eventEndDate.value && c.eventEndDate.value < c.eventDate.value) { missing.push('a last day on or after the event date'); }
  if (c.followUpDate.invalid) { missing.push('a follow-up date of today or later'); }
  return missing;
}


onSelect(event: any) {
  if(event){
    const selectedIds = event.map((item: any) => item.venueId); 

    this.selectedVenueIds = this.selectedVenueIds.filter(id => selectedIds.includes(id));
  
    selectedIds.forEach(id => {
      if (!this.selectedVenueIds.includes(id)) {
        this.selectedVenueIds.push(id);
      }
    });
  
    this.venueIdsString = this.selectedVenueIds.join(',');
  }
  this.matchAllVenues();
  this.showBooked();
}

/** "All venues" is on exactly while every hall is chosen: it stayed on after some were taken off again (ENQ-07). */
private matchAllVenues(): void {
  const all: any[] = this.venueData$ ?? [];
  if (all.length) { this.isAllVenueSelected = all.every(v => this.selectedVenueIds.includes(v.venueId)); }
}

onSelectTime(event: any) { this.chooseTimes(event.map((item: any) => item.eventTimeId)); }

  /**
   * An enquiry being typed: something entered by hand, or a customer's name, phone or note. Leaving the page or pressing Cancel
   * threw it away without a word (review N-UI-9, 13 Dec 2026). A date or venue brought over from the Calendar alone is not counted.
   */
  hasUnsavedChanges(): boolean {
    if (!this.form || this.saving) { return false; }
    const v = this.form.getRawValue();
    return this.form.dirty || [v.guestName, v.phonenumber, v.comment].some(x => String(x ?? '').trim() !== '');
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  async onclickcancel(){
    if (this.hasUnsavedChanges() && !(await confirmDiscard('The details typed for this enquiry will be cleared.'))) { return; }
    this.resetForm();
  }

  /** Clears the form and everything the venue and time pickers remembered, without reloading the page. */
  private resetForm() {
    this.autoExecutive = this.ownName;
    // The selects go back to their first choice ("Select type", "Not recorded", "Me"): reset alone left them blank.
    this.form.reset({ followUpType: 'call', personName: this.ownName, eventTypeId: '', leadSourceId: '', ownerUserId: null, messageOptIn: false,
      eventsId: '', eventDate: '', eventEndDate: '', guestName: '', phonenumber: '', venueIds: '', eventTimeIds: '', comment: '', guestCount: '', budget: '', followUpDate: '' });
    this.allVenuesNeedsDate = false;
    this.saveRefused = false;
    this.knownCustomer = null;
    this.phoneTyped$.next('');   // and a look-up still on its way is dropped
    this.selectedVenueIds = [];
    this.venueIdsString = '';
    this.wantedTimeIds = [];
    this.saveWaits = false;
    this.isAllVenueSelected = false;
    this.days$.next();
  }

  /** Picking an owner fills in the attending executive unless a name was typed by hand; "Me" puts the signed-in person back. */
  onOwnerChange(): void {
    const id = this.form.controls.ownerUserId.value;
    const owner = this.owners.find(o => o.userId === Number(id));
    const current = this.form.controls.personName.value?.trim();
    if (current && current !== this.autoExecutive) { return; }   // a name typed by hand stays
    const name = owner ? owner.userName : this.ownName;
    if (name) {
      this.form.controls.personName.setValue(name);
      this.autoExecutive = name;
    }
  }

  /** True while a save is on its way: the button is locked so a double click cannot make two enquiries. */
  saving = false;
  /** Save was pressed while the free slots of a new day were being checked: it goes on once the answer is in, unless a time was removed. */
  saveWaits = false;

  post(val){
    if (this.saving || this.saveWaits) {
      return;
    }
    // The same rules the API enforces: the guest, a phone number, who follows it up and a venue (see `missing`).
    const missing = this.missing();

    // Said beside the Save button, not in a pop-up, and the cursor goes to the first field to fix (T38).
    if (missing.length) {
      // a wrong guest count, budget or follow-up date sits in the shut "More details": open it so the field to fix is on screen
      if ([this.form.controls.guestCount, this.form.controls.budget, this.form.controls.followUpDate].some(c => c.invalid)) { this.moreOpen = true; }
      this.form.markAllAsTouched();
      this.saveRefused = true;
      setTimeout(() => (document.querySelector<HTMLElement>('.aq-card [aria-invalid="true"]')
        ?? (!this.venueIdsString ? document.querySelector<HTMLElement>('#venueIds input') : null))?.focus());
      return;
    }
    this.saveRefused = false;
    if (this.checking && this.selectedTimeIds.length) { this.saveWaits = true; return; }

    const obj = {
      "eventDate": val.eventDate ? new Date(val.eventDate) : null,
      // Multi-day: the last day if one is given, otherwise the event date.
      "eventEndDate": val.eventEndDate ? new Date(val.eventEndDate) : val.eventDate ? new Date(val.eventDate) : null,
      "personName": val.personName,
      "guestName": val.guestName,
      "phonenumber": val.phonenumber,
      "venueIds": this.venueIdsString,
      "eventTypeId": val.eventTypeId ? parseInt(val.eventTypeId) : null,
      "eventTimeIds": this.timeIdesString,
      "guestCount": val.guestCount ? parseInt(val.guestCount) : null,
      "budget": val.budget !== '' && val.budget != null ? Number(val.budget) : null,
      "leadSourceId": val.leadSourceId ? parseInt(val.leadSourceId) : null,
      "messageOptIn": !!val.messageOptIn,
      // Whose enquiry it is; only sent by someone who may assign bookings (the API refuses it from anyone else).
      // "Me" is sent as the signer's own id, so a colleague's name typed as the executive does not give it to them.
      "ownerUserId": this.perm.has('events.assign') && this.owners.length ? Number(val.ownerUserId ?? this.loginid) || null : null,
      "createdBy": this.loginid,
      "createdDate": new Date(),
      "comment": val.comment,
    };

    this.saving = true;
    this.service.postevents(obj).subscribe({
      next: (created: any) => {
        this.saving = false;
        const followUpDate = val.followUpDate;
        const followUpType = val.followUpType || 'call';
        // Stay on the page: reloading it threw the success message away before it could be read.
        this.resetForm();
        this.lastSaved = created?.eventsId
          ? { eventsId: created.eventsId, guestName: val.guestName, listedUnder: AddqueryComponent.listedUnder(val.eventDate, val.eventEndDate, this.todayIso) }
          : null;
        if (!this.lastSaved) { this.toast.success('Saved', 'The enquiry is added.'); }

        // The first follow-up, if one was asked for. The enquiry is already saved, so a problem here is
        // reported on its own instead of undoing the enquiry.
        if (followUpDate && created?.eventsId && this.perm.has('followups.manage')) {
          this.followUps.create({ eventsId: created.eventsId, dueDate: followUpDate, type: followUpType }).subscribe({
            next: () => this.toast.success('Planned', 'Follow-up added.'),
            error: (error) => Swal.fire({
              icon: 'warning',
              title: 'The enquiry was saved, but not the follow-up',
              text: apiErrorText(error, 'You can add it on the booking\'s own page.'),
            }),
          });
        }
      },
      error: (error) => {
        this.saving = false;
        this.lastSaved = null;
        Swal.fire({
          icon: 'error',
          title: 'The enquiry was not saved',
          text: apiErrorText(error, 'Please check the details and try again.'),
        });
      },
    });
  }

}
