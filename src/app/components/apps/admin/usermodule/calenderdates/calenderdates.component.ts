import { ChangeDetectorRef, Component, DestroyRef, ElementRef, Input, OnInit, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { Latest } from 'src/app/shared/utils/latest';
import type { DaySlotState, DaySlots } from 'src/app/shared/services/calender.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { EMPTY, Observable, Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import {CalenderService} from '../../../../../shared/services/calender.service'
import {EventDataService} from '../../../../../shared/services/event-data.service'
import { ModalService } from 'src/app/shared/services/modal.service';
import Swal from 'sweetalert2';
import { ReportsService } from '../../../../../shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReason, LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { readStoredUser } from 'src/app/shared/services/auth-token';
import { BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { pageError } from 'src/app/shared/utils/page-error';

@Component({
    selector: 'app-calenderdates',
    templateUrl: './calenderdates.component.html',
    styleUrls: ['./calenderdates.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CalenderdatesComponent implements OnInit {
  private fb = inject(FormBuilder);
  service = inject(ReportsService);
  private calendarService = inject(CalenderService);
  private modalService = inject(ModalService);
  private cdr = inject(ChangeDetectorRef);
  private formBuilder = inject(FormBuilder);
  private eventsdata = inject(EventDataService);
  private toast = inject(ToastService);

  /** What the signed-in user may do. Drives which buttons and forms are shown. */
  public perm = inject(PermissionService);
  private bookings = inject(BookingHistoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private leadSourcesService = inject(LeadSourcesService);
  /** Lead sources for the edit dialog's "How did they hear of us?" list. */
  leadSources: LeadSource[] = [];
  private lostReasonsService = inject(LostReasonsService);
  /** Reasons offered when an enquiry is marked as lost. */
  lostReasons: LostReason[] = [];
  /** For a tentative event: when its hold lapses, and the status it had when the dialog opened. */
  holdExpiresAt: string | null = null;
  savedStatus: number | null = null;

  showedit =false;
  months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  currentMonthIndex = 0; // Default to January
  currentYear = new Date().getFullYear(); // Current year
  selectedIndex:any;
  todayDate: any;
  nextDate: any;
  previousDay: any;
  selectedDate: Date;
  day1: any='';
  day2: any='';
  day3: any='';
  previousdate: any;
  currentdate: any;
  loginroleid: any;
  viewdails: any;
  eventstarttime: any;
  eventendtime: any;
  // Method to generate image URL based on month and year
  getImageUrl(month: string, year: number): string {
    // Example logic to generate or retrieve the image URL
    // This is just a placeholder. You'll need to replace this with actual logic
    return `path/to/images/${month.toLowerCase()}-${year}.jpg`;
  }


 




  calendarData: any;
  specialdates: object;
  oneeventdata: any;
  clickedMonth: any;
  venuedata$: Observable<any[]>;
  eventtypedata: object;
  eventtimedata: object;
  venuedata: object;
  name: string;
  containerHeight = 50;
  typeata$: Observable<{ label: any; value: any; }[]>;
  statusdata: object;
  eventFoodtypedata: object;
  showevents: boolean = false;
  
  
  
  /** Row version of the event open in the edit form (see the API's optimistic concurrency). */
  editRowVersion: string | null = null;
  /** The booking open in the edit dialog (the dialog itself is <app-editevent>). */
  editing: any = null;
  /**
   * The booking clicked may be changed here: the user can edit bookings and may see this one. A seller who sees only their own
   * bookings used to get the edit dialog for anyone's, and the save answered "Event not found"; it now opens read-only.
   */
  editingAllowed = false;
  test:any; 
  myForm: any;   
  dropdownList = [];
  selectedItems = [];
  dropdownSettings = {};
  defaultBindingsList: { value: string; label: string; job: string; }[];
  multipleSelectedVenue: number[] = [];
  multipleSelectedEventTime:any;
  eventTimeData: any;
  status: any;
  eventStatusId: number=0;
  loginid: any;
  roleid: any;   
  bootstrap: any;
  currentStatus: any;

  onecalendarData: object;
  /** The chosen day's bookings with the day before and after; null until they arrive. */
  eventdatedata: any = null;
  /** The chosen day's bookings could not be loaded: the panel says so and offers to try again. */
  dayFailed = '';
  currentdateselected: any;
  years: number[] = [];
  constructor() 
  {
    // Last year to five years ahead: the arrows now go back past January, so last December must be reachable.
    const currentYear = new Date().getFullYear();
    for (let i = currentYear - 1; i <= currentYear + 5; i++) {
      this.years.push(i);
      
    }

    const currentDate = new Date();
const currentMonth = currentDate.getMonth(); // Note: getMonth() returns a zero-based index (0 for January, 1 for February, etc.)
this.selectedIndex = this.months.indexOf(this.months[currentMonth]);
    this.applyLatestMonth();
    this.applyLatestWeek();
  }
  @Input() month: string;
  selected: boolean = false;

  toggleSelection(i:any) {
    
      this.selectedIndex = i
    
    this.currentMonth();
  }

  ngOnInit(): void {
    if (this.perm.has('lookups.view')) {
      this.leadSourcesService.list().subscribe(sources => this.leadSources = sources);
      this.lostReasonsService.list().subscribe(reasons => this.lostReasons = reasons);
    }

    let user;
    if (typeof window !== 'undefined' && window.localStorage) {
      user = localStorage.getItem('user');
    }
    const userdata = JSON.parse(user);
    if(userdata!=undefined){

      this.loginroleid = userdata.userdata.roleId;
    }
    this.myForm = this.fb.group({
      fname: ['']
    });
  
    this.restoreView();
    this.toggleSelection(this.selectedIndex);
      this.currentYear = new Date().getFullYear()
      this.getSpecialDates();
      // The whole-year calendar and the four pick lists used to load here too, for a form this screen no longer has (the
      // booking dialog loads its own lists), and the month was asked for twice. Only what the page draws is loaded now.
      if (this.view === 'week') {
        this.weekStart = this.mondayOf(new Date());
        this.loadWeek();
      }
  }

  onchangeyear(val){
    this.show(Number(val.target.value), this.currentMonthIndex);
  }
  currentMonth() {

   const month = this.selectedIndex+1;
   this.getonecaledetdata(month);
   this.currentMonthIndex=this.selectedIndex;
    return this.months[this.currentMonthIndex];

 }
/**
 * Reloads the month the grid is showing, after an edit. Unlike getonecaledetdata it
 * leaves showedit alone, so it is safe to call from a save handler. The save paths used
 * to refresh only calendarData, which the grid does not read, so a saved status change
 * showed in the details card but the coloured dot stayed stale until a page reload.
 */
refreshDisplayedMonth(){
  this.monthRequests$.next({ year: this.currentYear, month: this.currentMonthIndex + 1, reveal: false });
}
/** Try again after the month failed to load. */
retryMonth(): void {
  if (this.lastMonthRequest) this.monthRequests$.next(this.lastMonthRequest);
}
getonecaledetdata(month){
  this.monthRequests$.next({ year: this.currentYear, month, reveal: true });
}
/**
 * Every load of the month grid goes through here. switchMap drops the answer for a month the person has already moved
 * past: clicking the arrows quickly used to let a slow January answer land after February's, under a February label.
 */
private readonly monthRequests$ = new Subject<{ year: number; month: number; reveal: boolean }>();
/** The month could not be loaded: the grid and agenda say so instead of showing the month before under the new label. */
monthFailed = '';
/** Which month onecalendarData holds ("2026-12"), and the last request, for Try again. */
private shownMonthKey = '';
private lastMonthRequest: { year: number; month: number; reveal: boolean } | null = null;
private applyLatestMonth(): void {
  this.monthRequests$.pipe(
    switchMap(r => {
      const key = `${r.year}-${r.month}`;
      // Another month: drop the one on screen, so a slow or failed answer never leaves last month's bookings under this label.
      if (key !== this.shownMonthKey) this.onecalendarData = null;
      this.monthFailed = '';
      this.lastMonthRequest = r;
      return this.calendarService.onecalenderdates(r.year, r.month).pipe(
        map(data => ({ data, reveal: r.reveal, key })),
        catchError(e => { this.monthFailed = pageError(e); return EMPTY; }),
      );
    }),
    takeUntilDestroyed(this.destroyRef),
  ).subscribe(({ data, reveal, key }) => {
    this.onecalendarData = data;
    this.shownMonthKey = key;
    if (!reveal) return;
    this.showedit=true;
    // On a narrow screen the grid scrolls sideways: bring today into view when this is the current
    // month, and start from the first day for any other month.
    setTimeout(() => {
      const today = document.querySelector('.cal-th-today');
      if (today) {
        today.scrollIntoView({ inline: 'center', block: 'nearest' });
      } else {
        document.querySelector('.cal-grid-wrap')?.scrollTo({ left: 0 });
      }
    });
  });
}
 /**
  * Shows one month. The arrows cross into the next or previous year: they used to stop at December and January, so in
  * December nobody could move on to January. The month chips, the year list and the special dates follow along.
  */
 private show(year: number, monthIndex: number): void {
    const first = new Date(year, monthIndex, 1);
    const y = first.getFullYear();
    const m = first.getMonth();
    if (y < this.years[0] || y > this.years[this.years.length - 1]) return;
    this.showEarlier = false;   // back in this month, the agenda starts from today again
    this.currentYear = y;
    this.currentMonthIndex = m;
    this.selectedIndex = m;
    this.getonecaledetdata(m + 1);
    if (this.view === 'week') {
      const now = new Date();
      const inThisMonth = now.getFullYear() === y && now.getMonth() === m;
      this.weekStart = this.mondayOf(inThisMonth ? now : first);
      this.loadWeek();
    }
 }

 get canGoBack(): boolean {
    return Number(this.currentYear) > this.years[0] || this.currentMonthIndex > 0;
 }

 get canGoForward(): boolean {
    return Number(this.currentYear) < this.years[this.years.length - 1] || this.currentMonthIndex < 11;
 }

 nextMonth() {
    this.show(Number(this.currentYear), this.currentMonthIndex + 1);
 }

 previousMonth() {
    this.show(Number(this.currentYear), this.currentMonthIndex - 1);
 }

 goToToday() {
    const now = new Date();
    this.show(now.getFullYear(), now.getMonth());
 }
  getVenues() {
    this.eventsdata.getvenue().subscribe(apidata=>{
      this.venuedata = apidata;
     
    }) 
    // A login saved by an older build may have no `userdata`: read it without throwing (the screen used to fail to open).
    const signedIn = readStoredUser()?.userdata;
    this.loginid = signedIn?.userId ?? null;
    this.roleid = signedIn?.roleId ?? null;

   }
  // getVenues() {
  //   this.eventsdata.getvenue().pipe(
  //      map((apidata: any[]) => apidata.map(item => ({ label: item.venueName, value :item.venueId })))
  //   ).subscribe(transformedData => {
  //      this.venuedata =transformedData;
  //      
  //   });
  //  }
   getType(){
    this.eventsdata.gettype().subscribe(apidata=>{
      this.eventtypedata = apidata;
      
    })
  }
   getFoodType(){
    this.eventsdata.getfoodtypes().subscribe(apidata=>{
      this.eventFoodtypedata = apidata;
      
    })
  }
   getStatus(){
    this.eventsdata.getStatus().subscribe(apidata=>{
      this.statusdata = apidata;
      
    })
  }
  getTimes(date:Date,venues:string){
   
    this.eventsdata.getTime(date,venues).subscribe((apidata:any)=>{
      
      this.eventTimeData= apidata   
      
    } 
    )  } 
  
  //   pipe(
  //     map((apidata: any[]) => apidata.map(item => ({ label: item.eventTimeName , value :item.eventTimeId})))
  //  ).subscribe(transformedData => {
  //     this.typeata$ = of(transformedData);
 
  //  });
  
  // } 
  getcalenderdata(id){
    this.calendarService.calenderdates(id).subscribe(data => {
      this.calendarData = data;
 
    });

  }
  adjustContainerHeight(newHeight: number) {
    this.containerHeight = newHeight;
  }
  /** True for today's column, so it can be marked and scrolled into view. */
  isToday(date: string): boolean {
    const d = new Date(date);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }

  isSpecialDate(date: string): boolean {
    
    if (this.specialdates) {
      const specialDatesArray = Object.values(this.specialdates);
      const dateToCompare = date.split('T')[0]; // Extract the date part
      return specialDatesArray.some(specialDate => specialDate.date.split('T')[0] === dateToCompare);
    }
    return false; // Handle the case when this.specialdates is undefined or null
  }
  
  
  toggleWithGreeting(tooltip, greeting: string) {
    if (tooltip.isOpen()) {
      tooltip.close();
    } else {
      tooltip.open({greeting});
    }
  }
  
  /** Every special date, whatever its year: with the shown year's only, a week across New Year left January unmarked (CAL-05, 1 Jan 2027). */
  getSpecialDates() {
    this.calendarService.specialdates().subscribe((data: any) => {
      this.specialdates = (data ?? []).filter(c => c.date);
    });
  }
  
  
  /** What the venue is held for on this day besides events: setup before and clearing up after (empty when nothing). */
  bufferNote(day: any, venue: any): string | null {
    const held = (day.buffers ?? []).filter((b: any) => b.venueId === venue.venueId);
    if (!held.length) { return null; }
    return held.map((b: any) => `${b.kind === 'setup' ? 'Setup' : 'Clearing up'} at ${b.eventTimeName}`).join('; ');
  }

  /**
   * The status a day's cell shows for a venue, the strongest first: confirmed, then held, open, lost (as the colours always did).
   * Each has its own shape too (T38), so the calendar does not rely on colour alone.
   */
  cellStatus(day: any, venue: any): 'confirmed' | 'tentative' | 'lapsed' | 'open' | 'lost' | null {
    const here = (day.events ?? []).filter((e: any) => (e.venuelist ?? []).some((v: any) => v.venueId === venue.venueId));
    if (!here.length) return null;
    if (here.some((e: any) => e.eventStatusId == 2)) return 'confirmed';
    // a hold whose time has passed is not shown as a live hold (the server returns it to Open on its next sweep)
    if (here.some((e: any) => e.eventStatusId == 1 && !this.isLapsed(e))) return 'tentative';
    if (here.some((e: any) => e.eventStatusId == 1)) return 'lapsed';
    if (here.some((e: any) => e.eventStatusId == 0 || e.eventStatusId == null)) return 'open';
    if (here.some((e: any) => e.eventStatusId == 3)) return 'lost';
    return 'tentative';
  }

  /** What a cell says to a screen reader: the venue, the day and what is booked. */
  cellLabel(day: any, venue: any): string {
    const status = this.cellStatus(day, venue);
    const when = `${day.weekDay ?? ''} ${this.getFormattedDate(day.date)}`.trim();
    const what = status === 'confirmed' ? 'confirmed booking' : status === 'tentative' ? 'held' : status === 'lapsed' ? 'hold lapsed'
      : status === 'open' ? 'enquiry' : status === 'lost' ? 'lost enquiry' : 'nothing booked';
    return `${venue.venueName}, ${when}: ${what}`;
  }

  onviewdeails(item,content)
  {
    this.editing = item;
    this.viewdails = null;
    this.editingAllowed = this.perm.canEditEvents && this.perm.canSeeEvent(item?.ownerUserId);
    if (!this.editingAllowed) {
      this.geteventdetails(item.eventsId);
    }
    this.modalService.open(content, { size: 'lg'});
  }

  /** The shared dialog saved (or sent the change for approval): close it and redraw the calendar and the day's list. */
  onEventSaved() {
    this.modalService.dismissAll();
    this.editing = null;
    this.refreshDisplayedMonth();
    if (this.view === 'week') this.loadWeek();
    if (this.currentdateselected) this.getoncedatedata(this.currentdateselected);
    // The save may have taken or freed a slot: the table kept saying Free for a hall just confirmed (CAL-04, 1 Jan 2027).
    if (this.selectedDay) this.loadDaySlots(this.selectedDay);
  }

  geteventdetails(id: number) {
    // A failed load left the read-only dialog empty, with nothing to close it on but the cross: show the row it was opened from.
    // Floor staff see the calendar without events.view, and every click raised a "Not allowed" pop-up (review CON-2, 10 Dec 2026):
    // without it the row the calendar already has is shown, and a refusal is never a pop-up. So it is for someone else's booking when
    // the user sees only their own: the API would answer "not found".
    if (!this.perm.canSeeEvent(this.editing?.eventsId === id ? this.editing.ownerUserId : null)) {
      if (this.editing?.eventsId === id) this.viewdails = this.editing;
      return;
    }
    this.bookings.booking(id).subscribe({
      next: (apidata: any) => { if (this.editing?.eventsId === id) this.viewdails = apidata; },
      error: () => { if (this.editing?.eventsId === id) this.viewdails = this.editing; },
    });
  }

  /** The day of the month as two digits, for the grid's date headers. */
  getFormattedDate(date: string): string {
    const day = new Date(date).getDate();
    return day.toString().padStart(2, '0');
  }
  /**
   * A day chosen in the month or week grid. Its details open under the grid, which was below the screen, so a click seemed to do
   * nothing (UI-02, 23 Dec 2026): the page now moves to them.
   */
  onclickdata(day, from?: EventTarget | null) {
    this.showedit = false;
    const date = day.date;
    this.selectedDay = this.dayKey(date);
    this.currentdateselected = date;
    this.openedFrom = from instanceof HTMLElement ? from : null;
    // another day: the last day's bookings must not stand under this one while the answer is on its way, or if it never comes
    if (this.dayKey(this.eventdatedata?.currentdate) !== this.selectedDay) { this.eventdatedata = null; }
    this.getoncedatedata(date);
    this.loadDaySlots(this.selectedDay);
    this.showDayPanel();
  }

  /** The cell the open day was chosen from: closing the day goes back to it. */
  private openedFrom: HTMLElement | null = null;

  /** Brings the chosen day's details into view, with the keyboard and the screen reader on their heading (the date). */
  private showDayPanel(): void {
    setTimeout(() => {
      const panel = this.host.querySelector<HTMLElement>('.cal-daypanel');
      this.goTo(panel?.querySelector<HTMLElement>('h2'), panel, 'start');
    });
  }

  private goTo(focus: HTMLElement | null | undefined, area: HTMLElement | null | undefined, block: ScrollLogicalPosition): void {
    focus?.focus({ preventScroll: true });
    area?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block, inline: 'nearest' });
  }
  sortEventsByStatus(events, customOrder) {
    return events.sort((a, b) => {
      const indexA = customOrder.indexOf(a.eventStatusId);
      const indexB = customOrder.indexOf(b.eventStatusId);
  
      
      return (indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA) - 
             (indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB);
    });

  }
 customOrder = [2, 1, 3, 0];

// Call the function
 
  /** One day panel answer at a time: clicking two days quickly could leave the first day's bookings under the second (review N-UI-13). */
  private readonly dayPanel = new Latest();

  /**
   * The chosen day's halls and slots, each booked, held or free, from the server (it knows which halls share space and which slots
   * are setup time). The panel listed the bookings but never said what was still free (review, UI improvement 4).
   */
  daySlots: DaySlots | null = null;
  daySlotsFailed = '';
  private readonly daySlotsCall = new Latest();

  loadDaySlots(day: string): void {
    this.daySlots = null;
    this.daySlotsFailed = '';
    this.daySlotsCall.run(this.calendarService.daySlots(day), {
      next: d => { this.daySlots = d; },
      error: e => { this.daySlotsFailed = pageError(e); },
    });
  }

  /** The halls of the day grid, minus those the hall filter hides. */
  get daySlotHalls(): DaySlots['halls'] {
    return (this.daySlots?.halls ?? []).filter(h => !this.hiddenVenues.has(h.venueId));
  }

  readonly slotWord: Record<DaySlotState, string> = { booked: 'Booked', held: 'On hold', free: 'Free' };

  getoncedatedata(date){
    this.dayFailed = '';
    this.dayPanel.run(this.calendarService.currentdateevents(date), { error: e => { this.eventdatedata = null; this.dayFailed = pageError(e); }, next: (apidata: any = [])=>{
      this.eventdatedata = apidata;
      // if(this.eventdatedata.previousDateEvents[0]?.eventDate)
        this.eventdatedata.currentDateEvents = this.sortEventsByStatus(this.eventdatedata.currentDateEvents, this.customOrder); 
        this.eventdatedata.nextDateEvents = this.sortEventsByStatus(this.eventdatedata.nextDateEvents, this.customOrder); 
        this.eventdatedata.previousDateEvents = this.sortEventsByStatus(this.eventdatedata.previousDateEvents, this.customOrder); 
        this.previousdate=this.eventdatedata.previousdate;
      this.currentdate=this.eventdatedata.currentdate;
      this.nextDate=this.eventdatedata.nextdate;
      if (this.eventdatedata.previousDateEvents[0]?.eventDate) { 
    
        const date = new Date(this.eventdatedata.previousDateEvents[0]?.eventDate);
        this.day1 = date
    
        const day2 = new Date(date); 
        day2.setDate(day2.getDate() + 1); 
        this.day2 = day2
    
        const day3 = new Date(date); 
        day3.setDate(day3.getDate() + 2); 
        this.day3 = day3
    }  
    
    if (this.eventdatedata.currentDateEvents[0]?.eventDate) { 
  
      const date = new Date(this.eventdatedata.currentDateEvents[0]?.eventDate);
      this.day2= date
  
      const day1 = new Date(date); // Creating a new Date object for day1
      day1.setDate(day1.getDate() - 1); // Decrementing the date by 1 day
      this.day1 = day1
  
      const day3 = new Date(date); // Creating a new Date object for day3
      day3.setDate(day3.getDate() + 1); // Incrementing the date by 1 day
      this.day3 = day3
  }
  
      if(this.eventdatedata.nextDateEvents[0]?.eventDate){ 
        this.day3 = new Date(this.eventdatedata.nextDateEvents[0]?.eventDate);
       
        const date = new Date(this.eventdatedata.nextDateEvents[0]?.eventDate);
      this.day3= date
  
      const day1 = new Date(date); // Creating a new Date object for day1
      day1.setDate(day1.getDate() - 2); // Decrementing the date by 1 day
      this.day1 = day1
  
      const day2 = new Date(date); // Creating a new Date object for day3
      day2.setDate(day2.getDate() - 1); // Incrementing the date by 1 day
      this.day2 = day2
       
      }  
    } });
  }
  trackByEventsId(index: number, item: any): number {
    return item.eventsId;
  }

  //Options
  
  noofdays(val: string): number {
    const today = new Date();
    const date = new Date(val);
  
    // Calculate the difference in milliseconds
    const differenceMs = today.getTime() - date.getTime();
  
    // Convert milliseconds to days
    const days = Math.ceil(differenceMs / (1000 * 60 * 60 * 24));
  
    return days;
  }
  

  // ---- views, hall filter and the month summary (Phase 07) ---------------------------------------------------------------------
  // Everything below reads the same Calenderview month answer the grid always used; nothing here decides availability. A blank
  // cell only means nothing is recorded there: free slots are asked of the server on the enquiry form (EventTimes/booked).

  view: 'month' | 'week' | 'agenda' = 'month';
  /** Venues hidden by the hall filter (ids). Empty = every venue. */
  hiddenVenues = new Set<number>();
  /** The day picked in the grid (yyyy-mm-dd), for the day panel and its "New enquiry" link. */
  selectedDay: string | null = null;
  weekStart: Date | null = null;
  weekDays: any[] = [];
  weekVenues: any[] = [];
  weekLoading = false;
  weekFailed = '';
  private readonly storeKey = 'vx.calendar';

  /** Restores the person's last view and hall filter; a phone starts on the agenda, where a 31-column grid is unreadable. */
  restoreView(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storeKey) ?? 'null');
      if (saved?.view === 'month' || saved?.view === 'week' || saved?.view === 'agenda') this.view = saved.view;
      else this.view = typeof window !== 'undefined' && window.innerWidth <= 700 ? 'agenda' : 'month';
      if (Array.isArray(saved?.hidden)) this.hiddenVenues = new Set(saved.hidden.filter((n: any) => Number.isInteger(n)));
    } catch { /* a damaged entry just means the defaults */ }
  }

  private persistView(): void {
    try { localStorage.setItem(this.storeKey, JSON.stringify({ view: this.view, hidden: [...this.hiddenVenues] })); } catch { /* storage full or blocked */ }
  }

  setView(view: 'month' | 'week' | 'agenda'): void {
    if (view === this.view) return;
    this.view = view;
    this.persistView();
    if (view === 'week') {
      const now = new Date();
      const inShownMonth = now.getFullYear() === Number(this.currentYear) && now.getMonth() === this.currentMonthIndex;
      const chosen = this.selectedDay ? new Date(this.selectedDay + 'T00:00:00') : null;
      const anchor = chosen && this.inShownMonth(chosen) ? chosen
        : inShownMonth ? now : new Date(Number(this.currentYear), this.currentMonthIndex, 1);
      this.weekStart = this.mondayOf(anchor);
      this.loadWeek();
    }
  }

  /** The chosen day, or most of its week, is in the month on screen. A day chosen earlier in another month took Week back there (CAL-03, 1 Jan 2027). */
  private inShownMonth(day: Date): boolean {
    return [day, this.addDays(this.mondayOf(day), 3)].some(d => d.getFullYear() === Number(this.currentYear) && d.getMonth() === this.currentMonthIndex);
  }

  /** The arrows: a week at a time in week view, otherwise a month. */
  previous(): void { if (this.view === 'week') { this.shiftWeek(-7); } else { this.previousMonth(); } }
  next(): void { if (this.view === 'week') { this.shiftWeek(7); } else { this.nextMonth(); } }
  get canGoPrevious(): boolean { return this.view === 'week' ? this.weekInRange(-7) : this.canGoBack; }
  get canGoNext(): boolean { return this.view === 'week' ? this.weekInRange(7) : this.canGoForward; }
  get unit(): string { return this.view === 'week' ? 'week' : 'month'; }

  today(): void {
    if (this.view === 'week') {
      const now = new Date();
      this.weekStart = this.mondayOf(now);
      this.syncMonthTo(this.weekStart);
      this.loadWeek();
    } else {
      this.goToToday();
    }
  }

  private weekInRange(days: number): boolean {
    if (!this.weekStart) return false;
    const d = this.addDays(this.weekStart, days);
    const end = this.addDays(d, 6);
    return end.getFullYear() >= this.years[0] && d.getFullYear() <= this.years[this.years.length - 1];
  }

  private shiftWeek(days: number): void {
    if (!this.weekStart || !this.weekInRange(days)) return;
    this.weekStart = this.addDays(this.weekStart, days);
    this.syncMonthTo(this.addDays(this.weekStart, 3));
    this.loadWeek();
  }

  /** Keeps the month label, chips and year list on the month most of the week falls in, and loads that month for the summary. */
  private syncMonthTo(day: Date): void {
    const y = day.getFullYear();
    const m = day.getMonth();
    if (y === Number(this.currentYear) && m === this.currentMonthIndex) return;
    this.currentYear = y;
    this.currentMonthIndex = m;
    this.selectedIndex = m;
    this.monthRequests$.next({ year: y, month: m + 1, reveal: false });
  }

  /** The seven days from weekStart. A week that crosses a month end asks for both months (the same endpoint as the grid). */
  loadWeek(): void {
    if (!this.weekStart) return;
    const start = this.weekStart;
    const end = this.addDays(start, 6);
    const months = [[start.getFullYear(), start.getMonth() + 1]];
    if (end.getMonth() !== start.getMonth()) months.push([end.getFullYear(), end.getMonth() + 1]);
    this.weekLoading = true;
    this.weekFailed = '';
    this.weekRequests$.next({ start, end, months });
  }

  /** As for the month: the week arrows load through switchMap, so only the newest week's answer is drawn. */
  private readonly weekRequests$ = new Subject<{ start: Date; end: Date; months: number[][] }>();
  private applyLatestWeek(): void {
    this.weekRequests$.pipe(
      switchMap(({ start, end, months }) => forkJoin(months.map(([y, m]) => this.calendarService.onecalenderdates(y, m))).pipe(
        map((answers: any[]) => ({ start, end, answers })),
        catchError(e => of(pageError(e))),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(week => {
      this.weekLoading = false;
      if (typeof week === 'string') { this.weekFailed = week; this.weekDays = []; return; }
      const from = this.dayKey(week.start);
      const to = this.dayKey(week.end);
      this.weekDays = week.answers.flatMap(a => a?.days ?? []).filter((d: any) => this.dayKey(d.date) >= from && this.dayKey(d.date) <= to);
      this.weekVenues = week.answers[0]?.venuedata ?? [];
    });
  }

  get weekLabel(): string {
    if (!this.weekStart) return '';
    const end = this.addDays(this.weekStart, 6);
    const day = (d: Date) => String(d.getDate()).padStart(2, '0');
    const mon = (d: Date) => this.months[d.getMonth()].slice(0, 3);
    return this.weekStart.getMonth() === end.getMonth()
      ? `${day(this.weekStart)} – ${day(end)} ${mon(end)} ${end.getFullYear()}`
      : `${day(this.weekStart)} ${mon(this.weekStart)} – ${day(end)} ${mon(end)} ${end.getFullYear()}`;
  }

  // ---- hall filter
  get allVenues(): any[] { return (this.onecalendarData as any)?.venuedata ?? this.weekVenues ?? []; }
  get visibleVenues(): any[] { return this.allVenues.filter((v: any) => !this.hiddenVenues.has(v.venueId)); }
  get visibleWeekVenues(): any[] { return this.weekVenues.filter((v: any) => !this.hiddenVenues.has(v.venueId)); }
  get filtering(): boolean { return this.allVenues.some((v: any) => this.hiddenVenues.has(v.venueId)); }
  isVenueShown(id: number): boolean { return !this.hiddenVenues.has(id); }

  toggleVenue(id: number): void {
    if (this.hiddenVenues.has(id)) this.hiddenVenues.delete(id);
    else if (this.visibleVenues.length > 1) this.hiddenVenues.add(id);   // never hide the last one: an empty grid would say nothing
    this.hiddenVenues = new Set(this.hiddenVenues);
    this.persistView();
  }

  showAllVenues(): void {
    this.hiddenVenues = new Set();
    this.persistView();
  }

  /** A booking counts as shown when one of its venues is (or it has none recorded). */
  private shown(e: any): boolean {
    const venues = e?.venuelist ?? [];
    return !venues.length || venues.some((v: any) => !this.hiddenVenues.has(v.venueId));
  }

  // ---- what the cells and lists show
  private readonly rank: Record<string, number> = { '2': 0, '1': 1, '0': 2, 'null': 2, '3': 3 };

  /** The bookings at one venue on one day, confirmed first. */
  eventsAt(day: any, venue: any): any[] {
    return (day?.events ?? [])
      .filter((e: any) => (e.venuelist ?? []).some((v: any) => v.venueId === venue.venueId))
      .sort((a: any, b: any) => (this.rank[String(a.eventStatusId)] ?? 4) - (this.rank[String(b.eventStatusId)] ?? 4));
  }

  cellCount(day: any, venue: any): number { return this.eventsAt(day, venue).length; }

  /** The day's bookings at the venues being shown, confirmed first (the agenda and the day panel). */
  dayEvents(events: any[] | null | undefined): any[] {
    return (events ?? []).filter(e => this.shown(e))
      .sort((a: any, b: any) => (this.rank[String(a.eventStatusId)] ?? 4) - (this.rank[String(b.eventStatusId)] ?? 4));
  }

  /** Days of the shown month with at least one booking at a shown venue. */
  get agendaDays(): any[] {
    const days = ((this.onecalendarData as any)?.days ?? []).filter((d: any) => this.dayEvents(d.events).length);
    return this.hidingEarlier ? days.filter((d: any) => !this.isPast(d.date)) : days;
  }

  /**
   * In the current month the agenda starts from today; the days already gone are one tap away. It started on the 1st, so on a phone
   * the day's bookings were a long scroll down (review, UI improvement 6). Other months show every day.
   */
  showEarlier = false;
  get hidingEarlier(): boolean {
    const now = new Date();
    return !this.showEarlier && now.getFullYear() === Number(this.currentYear) && now.getMonth() === this.currentMonthIndex;
  }
  get earlierDays(): number {
    if (!this.hidingEarlier) return 0;
    return ((this.onecalendarData as any)?.days ?? []).filter((d: any) => this.isPast(d.date) && this.dayEvents(d.events).length).length;
  }

  /** On a phone the year, month and hall pickers fold away behind "Filters", so the bookings start near the top. */
  filtersOpen = typeof window === 'undefined' || window.innerWidth > 700;

  /**
   * A Tentative booking whose hold time has passed. The server returns it to Open on its next sweep (every 15 minutes); until then
   * it must not look like a live hold. This compares the server's own expiry time with the clock, as the edit dialog's hold panel does.
   */
  isLapsed(e: any): boolean {
    return Number(e?.eventStatusId) === 1 && !!e?.holdExpiresAt && Date.parse(e.holdExpiresAt) < Date.now();
  }

  statusKey(e: any): 'confirmed' | 'tentative' | 'lapsed' | 'open' | 'lost' {
    const s = e?.eventStatusId;
    if (s == 2) return 'confirmed';
    if (s == 1) return this.isLapsed(e) ? 'lapsed' : 'tentative';
    if (s == 3) return 'lost';
    return 'open';
  }

  statusWord(e: any): string {
    return { confirmed: 'Confirmed', tentative: 'On hold', lapsed: 'Hold lapsed', open: 'Enquiry', lost: 'Lost' }[this.statusKey(e)];
  }

  // ---- the shown month in numbers (counted from the same answer, as the API states each booking)
  get monthSummary(): { confirmed: number; held: number; lapsed: number; open: number; lost: number } | null {
    const days = (this.onecalendarData as any)?.days;
    if (!days) return null;
    const out = { confirmed: 0, held: 0, lapsed: 0, open: 0, lost: 0 };
    const counted = new Set<number>();   // a booking of several days stands on each of them, and is one booking (CAL-01, 1 Jan 2027)
    for (const d of days) for (const e of d.events ?? []) {
      if (!this.shown(e) || counted.has(e.eventsId)) continue;
      counted.add(e.eventsId);
      const k = this.statusKey(e);
      if (k === 'confirmed') out.confirmed++; else if (k === 'tentative') out.held++; else if (k === 'lapsed') out.lapsed++;
      else if (k === 'lost') out.lost++; else out.open++;
    }
    return out;
  }

  // ---- dates
  /** yyyy-mm-dd: the API's dates as sent (local day), a Date by its local calendar day. */
  dayKey(value: any): string {
    if (value instanceof Date) {
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }
    return String(value ?? '').slice(0, 10);
  }
  isSelected(date: string): boolean { return !!this.selectedDay && this.dayKey(date) === this.selectedDay; }
  isPast(date: string): boolean { const t = new Date(); t.setHours(0, 0, 0, 0); return new Date(this.dayKey(date) + 'T00:00:00') < t; }

  private mondayOf(d: Date): Date {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  private addDays(d: Date, n: number): Date { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  /** Closes the day panel and goes back to the day it was opened from. */
  closeDay(): void {
    this.showedit = true;
    this.selectedDay = null;
    if (this.openedFrom?.isConnected) { this.goTo(this.openedFrom, this.openedFrom, 'center'); }
    this.openedFrom = null;
  }

  /** Opens a booking from a week cell or the agenda without also picking the day underneath. */
  openBooking(item: any, content: any, ev?: Event): void {
    ev?.stopPropagation();
    this.onviewdeails(item, content);
  }
}