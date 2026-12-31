import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, forkJoin, map, of, switchMap, timer } from 'rxjs';
import { CustomerRow, CustomersService } from 'src/app/shared/services/customers.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { FOLLOW_UP_TYPES, FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import Swal from 'sweetalert2';
import { BookingOwnerService, OwnerChoice } from 'src/app/shared/services/booking-owner.service';
import { readStoredUser } from 'src/app/shared/services/auth-token';
import { HasUnsavedChanges, confirmDiscard, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { apiErrorText } from 'src/app/shared/utils/api-error';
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

  /** The halls free on the chosen date, one row per hall with its slots (free true, booked false, unknown null). */
  availability: { venueId: number; venueName: string; slots: { id: number; name: string; free: boolean | null }[] }[] = [];
  /** idle: no date yet; loading; ready; error: the check failed for every hall. */
  availState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  private readonly availDate$ = new Subject<string>();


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

    this.watchAvailability();
    this.gettype();
    this.getvenues();
    this.prefillFromCalendar();
    this.loadSlots();
    this.availDate$.next(this.form.controls.eventDate.value || '');

    if (this.perm.has('events.assign')) { this.getowners(); }
    if (this.perm.has('lookups.view')) { this.getleadsources(); }
  }

  /**
   * A day (and venue) chosen on the Calendar: `?date=yyyy-mm-dd&venue=id`. It only fills the form; which slots are free there is
   * still asked of the server (loadSlots), as for a date typed by hand.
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
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
}

/** True while a missing list is being asked for again. */
get retrying(): boolean { return [...this.failedLists].some(l => this.loadingLists.has(l)); }

/** Asks again for the missing lists only. What was typed stays, and the halls are checked again if a date is already chosen. */
retryLists(): void {
  const ask: Record<PickList, () => void> = {
    venues: () => this.getvenues(), slots: () => this.loadSlots(), types: () => this.gettype(),
    owners: () => this.getowners(), sources: () => this.getleadsources(),
  };
  [...this.failedLists].forEach(l => ask[l]());
  if (this.availState === 'error') { this.availDate$.next(this.form.controls.eventDate.value || ''); }
}

/** Loads one list and remembers whether it failed. `latest` is false once a newer request for the same list was sent. */
private loadList(list: PickList, answer: Observable<any>, use: (rows: any) => void, latest: () => boolean = () => true): void {
  this.loadingLists.add(list);
  answer.subscribe({
    next: rows => { if (latest()) { this.listLoaded(list); use(rows); } },
    error: e => { if (latest()) { this.loadingLists.delete(list); this.failedLists.add(list); this.listsReason = pageError(e); } },
  });
}

private listLoaded(list: PickList): void {
  this.loadingLists.delete(list);
  this.failedLists.delete(list);
}

getvenues(){
  this.loadList('venues', this.service.getvenue(), rows => {
    this.venueData$ = rows;
    // "All venues" switched on while there were none to choose: choose them now, or the switch says "all" with nothing chosen.
    if (this.isAllVenueSelected && !this.selectedVenueIds.length) { this.getValue(true); }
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

geteventtime(){
  const ask = ++this.slotsAsk;
  this.loadList('slots', this.service.geteventtype(), rows => this.timedata = rows, () => ask === this.slotsAsk);
}

/**
 * Counts slot-list requests, so only the latest one is shown. Changing the date twice quickly sent two requests, and the answer for
 * the first date could arrive last and show its slots under the second date (review N-UI-7, 13 Dec 2026).
 */
private slotsAsk = 0;

/** Save was pressed with something missing, and neither a save nor a cleared form came after. */
private saveRefused = false;

/** What is missing, said beside the Save button once it was pressed: only what still is, so it goes as the fields are filled in (ENQ-04). */
get missingNote(): string | null {
  const missing = this.saveRefused ? this.missing() : [];
  return missing.length ? `Please add ${missing.join(', ')}.` : null;
}

/** What the slot list says under it: which slots are offered, or that none is free. */
slotsNote: string | null = null;

/**
 * The slots for the chosen date and venues (T38): every slot is listed, and one already booked there is marked "(booked)" and cannot
 * be picked, so a seller never offers a taken slot. Until both the date and a venue are chosen, every slot is offered as before.
 * A slot picked earlier that is no longer free is taken off the selection.
 */
loadSlots() {
  const date = this.form.controls.eventDate.value;
  const venues = this.venueIdsString;
  if (!date || !venues) {
    this.slotsNote = 'Choose the date and the venue to see which slots are free.';
    this.geteventtime();
    return;
  }
  const ask = ++this.slotsAsk;
  this.loadingLists.add('slots');
  forkJoin({ all: this.service.geteventtype(), free: this.service.getonTime(date, venues) }).subscribe({
    next: ({ all, free }: any) => {
      if (ask !== this.slotsAsk) { return; }   // a later date or venue was chosen meanwhile
      this.listLoaded('slots');
      const freeIds = new Set((free ?? []).map((t: any) => t.eventTimeId));
      this.timedata = (all ?? []).filter((t: any) => t.isActive !== false)
        .map((t: any) => freeIds.has(t.eventTimeId) ? t : { ...t, eventTimeName: `${t.eventTimeName} (booked)`, disabled: true });
      const kept = this.selectedTimeIds.filter(id => freeIds.has(id));
      if (kept.length !== this.selectedTimeIds.length) {
        this.selectedTimeIds = kept;
        this.timeIdesString = kept.join(',');
        this.form.controls.eventTimeIds.patchValue(kept);
      }
      this.slotsNote = freeIds.size === 0
        ? 'Nothing is free on that date at the chosen venues. Choose another date or venue.'
        : 'Slots already booked on that date at these venues are marked and cannot be picked.';
    },
    // A failed check must not read as "everything is free": say so, and offer the slots without marking any.
    error: e => {
      keepQuiet(e);   // the note under the slots says it
      if (ask !== this.slotsAsk) { return; }
      this.slotsNote = 'Could not check which slots are free on that date. Check the Calendar before promising one.';
      this.geteventtime();
    },
  });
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
  this.loadSlots();
  this.availDate$.next(value || '');
}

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

/**
 * Which halls are free on the chosen date: one call per active hall to the same `EventTimes/available` the slot list uses, so the
 * panel and the slot list can never disagree. A newer date cancels an older check; a hall whose check fails is shown as unknown,
 * never as free, and the panel says so when every hall failed.
 */
private watchAvailability(): void {
  this.availDate$.pipe(
    switchMap(date => {
      if (!date) { this.availState = 'idle'; this.availability = []; return of(null); }
      this.availState = 'loading';
      return forkJoin({ venues: this.service.getvenue(), slots: this.service.geteventtype() }).pipe(
        switchMap((base: any) => {
          const venues = (base.venues ?? []).filter((v: any) => v.isActive !== false);
          const slots = (base.slots ?? []).filter((t: any) => t.isActive !== false);
          if (!venues.length || !slots.length) { return of({ slots, rows: [] as any[] }); }
          return forkJoin(venues.map((v: any) => this.service.getonTime(date, String(v.venueId)).pipe(
            map((free: any) => ({ venue: v, free: new Set<number>((free ?? []).map((t: any) => t.eventTimeId)) as Set<number> | null })),
            catchError(() => of({ venue: v, free: null as Set<number> | null })),
          ))).pipe(map((rows: any) => ({ slots, rows })));
        }),
        catchError(() => of({ slots: [], rows: null as any })),
      );
    }),
    takeUntilDestroyed(this.destroyRef),
  ).subscribe((result: any) => {
    if (!result) { return; }
    if (!result.rows || (result.rows.length && result.rows.every((r: any) => r.free === null))) {
      this.availability = [];
      this.availState = 'error';
      return;
    }
    this.availability = result.rows.map((r: any) => ({
      venueId: r.venue.venueId,
      venueName: r.venue.venueName,
      slots: result.slots.map((t: any) => ({ id: t.eventTimeId, name: t.eventTimeName, free: r.free ? r.free.has(t.eventTimeId) : null })),
    }));
    this.availState = 'ready';
  });
}

/** True when this hall and slot are both chosen on the form. */
isPicked(venueId: number, slotId: number): boolean {
  return this.selectedVenueIds.includes(venueId) && this.selectedTimeIds.includes(slotId);
}

/**
 * A free slot clicked in the availability panel: the hall is added to the venue list and the slot toggled, exactly as if they had
 * been picked in the two lists. The slot list is then asked again, which drops a slot that is not free at every chosen hall.
 */
pickSlot(venueId: number, slotId: number): void {
  if (!this.selectedVenueIds.includes(venueId)) {
    this.selectedVenueIds = [...this.selectedVenueIds, venueId];
    this.venueIdsString = this.selectedVenueIds.join(',');
    this.form.controls.venueIds.setValue(this.selectedVenueIds);
    this.matchAllVenues();
  }
  this.selectedTimeIds = this.selectedTimeIds.includes(slotId)
    ? this.selectedTimeIds.filter(id => id !== slotId)
    : [...this.selectedTimeIds, slotId];
  this.timeIdesString = this.selectedTimeIds.join(',');
  this.form.controls.eventTimeIds.setValue(this.selectedTimeIds);
  this.loadSlots();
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
  this.loadSlots();
}

/** "All venues" is on exactly while every hall is chosen: it stayed on after some were taken off again (ENQ-07). */
private matchAllVenues(): void {
  const all: any[] = this.venueData$ ?? [];
  if (all.length) { this.isAllVenueSelected = all.every(v => this.selectedVenueIds.includes(v.venueId)); }
}

onSelectTime(event: any) {
  const selectedIds = event.map((item: any) => item.eventTimeId); 

  this.selectedTimeIds = this.selectedTimeIds.filter(id => selectedIds.includes(id));

  selectedIds.forEach(id => {
    if (!this.selectedTimeIds.includes(id)) {
      this.selectedTimeIds.push(id);
    }
  });

  this.timeIdesString = this.selectedTimeIds.join(',');
}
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
    this.availDate$.next('');
    this.knownCustomer = null;
    this.phoneTyped$.next('');   // and a look-up still on its way is dropped
    this.selectedVenueIds = [];
    this.venueIdsString = '';
    this.selectedTimeIds = [];
    this.timeIdesString = '';
    this.isAllVenueSelected = false;
    this.loadSlots();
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

  post(val){
    if (this.saving) {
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
