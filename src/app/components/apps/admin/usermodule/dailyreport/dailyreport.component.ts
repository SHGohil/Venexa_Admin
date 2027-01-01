import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Latest } from 'src/app/shared/utils/latest';
import { AbstractControl, FormBuilder, FormControl, FormGroup, MinLengthValidator, type ValidatorFn, Validators } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import { CalenderService } from 'src/app/shared/services/calender.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { TodaysqueryService } from 'src/app/shared/services/todaysquery.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import * as FileSaver from 'file-saver';
import { XlsxCell, xlsxBlob } from 'src/app/shared/utils/xlsx-writer';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReason, LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { readStoredUser } from 'src/app/shared/services/auth-token';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { pageError } from 'src/app/shared/utils/page-error';
import { statusWord } from 'src/app/shared/utils/booking-status';
import { phoneHas } from 'src/app/shared/utils/phone-match';
@Component({
    selector: 'app-dailyreport',
    templateUrl: './dailyreport.component.html',
    styleUrls: ['./dailyreport.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DailyreportComponent  implements OnInit {
  todaysservice = inject(TodaysqueryService);
  service = inject(ReportsService);
  private readonly address = new ListAddress();
  private calendarService = inject(CalenderService);
  private eventsdata = inject(EventDataService);
  private modalService = inject(ModalService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private toast = inject(ToastService);

  /** What the signed-in user may do. Drives which buttons and forms are shown. */
  public perm = inject(PermissionService);
  private leadSourcesService = inject(LeadSourcesService);
  /** Lead sources for the edit dialog's "How did they hear of us?" list. */
  leadSources: LeadSource[] = [];
  private lostReasonsService = inject(LostReasonsService);
  /** Reasons offered when an enquiry is marked as lost. */
  lostReasons: LostReason[] = [];
  /** For a tentative event: when its hold lapses, and the status it had when the dialog opened. */
  holdExpiresAt: string | null = null;
  savedStatus: number | null = null;

  activeTab: string = 'all';
  reportdata: any[]=[];
  statusid: any;
  viewdails: object;
  eventstatusData: object;
  form: FormGroup;
  multipleSelectedVenue: number[] = [];
  myForm: FormGroup<{ fname: FormControl<string>; }>;
  /** Row version of the event open in the edit form (see the API's optimistic concurrency). */
  editRowVersion: string | null = null;
  /** The booking open in the edit dialog (the dialog itself is <app-editevent>). */
  editing: any = null;
  specialdates: any[];
  venuedata: object;
  loginid: any;
  roleid: any;
  eventtypedata: object;
  eventFoodtypedata: any;
  statusdata: object;
  status: number;
  eventTimeData: object;
  test: any;
  currentStatus: any;
  eventStatusId: any;
  showedit: boolean;
  multipleSelectedEventTime: any;
  currentstate: any;
  loginroleid: any;
  eventstarttime: any;
  eventendtime: any;
  uniqueNames: string[];
  filtered_data: any[]=[];
  /** The list is the one of a date search, so the empty message can say so. */
  get searched(): boolean { return !!this.appliedRange; }
  setActiveTab(tab: string) {
    this.activeTab = tab;
    this.pg.reset();
    this.statusid = DailyreportComponent.statusOf(tab);
    if (this.appliedRange) {
      // A date search goes along to the new tab, as the other filters do: its dates stayed in the boxes while the list was no longer
      // the one of those dates (REP-04). "Clear all" ends it.
      this.startDate = this.appliedRange.from;
      this.endDate = this.appliedRange.to;
      this.searching = false;   // one still on its way for the tab left behind is dropped
      this.filterData();
      return;
    }
    if (this.activeTab == "history") {
      this.fullhistory(this.statusid)
    } else {
      this.getreport(this.statusid)
    }
    this.remember();
  }

  static readonly tabs = ['all', 'tentative', 'confirmed', 'lost', 'history'];
  /** The status a tab lists: Enquiries and History are Open (0), On hold 1, Confirmed 2, Lost 3. */
  static statusOf(tab: string): number {
    return ({ all: 0, tentative: 1, confirmed: 2, history: 0 } as Record<string, number>)[tab] ?? 3;
  }

  /** The date range of the search on screen, as it was sent (the date boxes may have been changed since); null without one. */
  appliedRange: { from: string; to: string } | null = null;

  /**
   * The tab, filters, date search and page are kept in the address, so Back from a booking (or a reload, or a shared link) shows
   * the same list; it used to open on Enquiries, page 1, with every filter cleared (review, UI improvement 3). Only turning the page
   * goes to the top: while someone types in the search, that pushed the box off a small screen (UI-08).
   */
  remember(toTop = false): void {
    this.address.remember({
      tab: this.activeTab !== 'all' ? this.activeTab : null,
      q: this.search.trim(),
      hall: this.hallId,
      exec: this.seleted_value,
      sort: this.sort !== 'date' ? this.sort : null,
      from: this.appliedRange?.from ?? null,
      to: this.appliedRange?.to ?? null,
      page: this.pg.page,
    }, toTop);
  }

  /** Puts back what the address names (see remember), then loads that list. */
  private restore(): void {
    const named = this.address.text('tab');
    const tab = DailyreportComponent.tabs.includes(named) ? named : 'all';
    this.search = this.address.text('q');
    this.hallId = Number(this.address.text('hall')) || null;
    this.seleted_value = this.address.text('exec');
    const sort = this.address.text('sort');
    this.sort = sort === 'date-desc' || sort === 'created' ? sort : 'date';
    const from = this.address.day('from'), to = this.address.day('to');
    if (from && to) {
      this.activeTab = tab;
      this.statusid = DailyreportComponent.statusOf(tab);
      this.startDate = from;
      this.endDate = to;
      this.pg.page = this.address.page;
      this.filterData();
    } else {
      this.setActiveTab(tab);
    }
    this.pg.page = this.address.page;
    this.remember();
  }


 skillStatus: any ;
year: number;
data: any;
openpercentage:any;
tentativepercentage:any;
confirmedPercentage:any;
lostPercentage:any;
years: number[] = [];
total: any;
startDate:any;
endDate:any;
seleted_value: string = '';
 constructor()
 {
  const currentYear = new Date().getFullYear();
  // From three years back: starting at this year, on 1 January last year's figures could no longer be chosen (review N-FE-16 to 29).
  for (let i = currentYear - 3; i <= currentYear + 5; i++) {
    this.years.push(i);
    
  }
 }

 ngOnInit()
 {
  if (this.perm.has('lookups.view')) {
    this.leadSourcesService.list().subscribe(sources => this.leadSources = sources);
    this.lostReasonsService.list().subscribe(reasons => this.lostReasons = reasons);
  }

  const currentyear = new Date().getFullYear()
  this.year = currentyear;
  this.getanalytics(this.year);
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
  this.restore();
  // The status, hall, event type, food type and special-date lists were loaded here and never used. Each needs lookups.view or
  // specialdates.view, which this page does not, so a custom role got a "Not allowed" pop-up on opening it (review N-UI-18).

this.form = this.fb.group({
  eventstatus:[''],
})

 }  
 onchangeyear(val){
  this.getanalytics(val.target.value)
 }
  /**
   * The year's bookings by status, as the API's Analytics answer gives them (by event date). Shown as one strip; the four radial
   * charts and the donut drew the same five numbers, with colours fixed in code.
   */
  analytics: { total: number; open: number; tentative: number; confirmed: number; lost: number } | null = null;
  analyticsFailed = '';

  getanalytics (val){
    this.year = Number(val);
    // Analytics needs dashboard.view; this page needs reports.view. Without the first, skip the call (no "Not allowed" pop-up).
    if (!this.perm.has('dashboard.view')) { this.analytics = null; return; }
    this.analyticsFailed = '';
    this.analyticsCall.run(this.todaysservice.getanalytics(val), {
      next: (apidata: any) => {
        this.analytics = { total: apidata.total, open: apidata.open, tentative: apidata.tentative, confirmed: apidata.confirmed, lost: apidata.lost };
        this.total = apidata.total;
      },
      error: e => { this.analytics = null; this.analyticsFailed = pageError(e); },
    });
  }

  share(n: number): number {
    return this.analytics?.total ? (n / this.analytics.total) * 100 : 0;
  }

 phoneNumberValidator(): ValidatorFn {
  return (control: AbstractControl): {[key: string]: any} | null => {
    const value: string = control.value;
    if (!value) {
      return null; // If value is empty, leave validation to the required validator
    }
    const isValidLength = value.length >= 6 && value.length <= 15;
    return isValidLength ? null : { 'invalidLength': {value: control.value} };
  };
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
}
convertToIST(val: string): string {
  // bumpIN/bumpOUT are null until the event is actually bumped in/out, even
  // for events *ngIf gates as eventStatusId==2 - without this, new Date(null)
  // produces an Invalid Date and every field below becomes NaN, which the
  // date pipe then throws on rather than rendering.
  if (!val) {
    return null;
  }
  // Create a Date object from the input string
  const date = new Date(val);
 
  // Adjust the date to IST (GMT+05:30)
  // Add 5 hours and 30 minutes to the UTC time
  date.setHours(date.getHours() + 5);
  date.setMinutes(date.getMinutes() + 30);
 
  // Format the date and time to "YYYY-MM-DDTHH:mm:ss"
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-indexed
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  const second = String(date.getSeconds()).padStart(2, '0');
 
  const istDate = `${year}-${month}-${day}T${hour}:${minute}:${second}`;
 
  return istDate;
 }
getTimes(date:Date,venues:string){
 
  this.eventsdata.getTime(date,venues).subscribe((apidata:any)=>{
    
    this.eventTimeData= apidata   
    
  } 
  )  } 
 getFoodType(){
  this.eventsdata.getfoodtypes().subscribe(apidata=>{
    this.eventFoodtypedata = apidata;
    
  })
}

 getSpecialDates(id: number) {
    
  this.calendarService.specialdates().subscribe((data: any[]) => { // Assuming data is an array
    this.specialdates = data.filter(c => c.year === id);
  
  });
}


noofdays(val: string): number {
  const today = new Date();
  const date = new Date(val);

  // Calculate the difference in milliseconds
  const differenceMs = today.getTime() - date.getTime();

  // Convert milliseconds to days
  const days = Math.ceil(differenceMs / (1000 * 60 * 60 * 24));

  return days;
}

  /** The distinct sales-executive names in the rows (first spelling wins), for the filter dropdown. */
  private uniqueExecutives(rows: any[]): string[] {
    const seen = new Map<string, string>();
    for (const row of rows) {
      const name = row?.personName;
      if (!name) { continue; }
      const key = name.toLowerCase();
      if (!seen.has(key)) { seen.set(key, name); }
    }
    return Array.from(seen.values());
  }

  /** Takes the executives and the names of the halls from the rows just loaded, for the two filter boxes. */
  private offerFrom(rows: any[]): void {
    this.uniqueNames = this.uniqueExecutives(rows);
    for (const row of rows) { for (const v of row.venuelist ?? []) { this.hallNames.set(v.venueId, v.venueName); } }
  }
  /** Every hall seen since the page opened: a chosen one keeps its name on a tab that has no booking there. */
  private readonly hallNames = new Map<number, string>();

  /**
   * One list answer at a time. The tabs, History and the date search fill the same list, and a slower answer for the tab left
   * behind landed last and showed under the new one (the F5 race, review N-FE-16 to 29). The year strip likewise.
   */
  private readonly listCall = new Latest();
  private readonly analyticsCall = new Latest();

  /** An upcoming-events tab. The API returns only this status (0 = Open) and only today onwards. */
  getreport(id){
    this.currentstate = id;
    this.listFailed = '';
    this.reportdata = null;
    this.searching = false;   // a date search still on its way is dropped below
    this.listCall.run(this.service.getDailyquery(id, { when: 'upcoming' }), {
      next: (apidata: any[]) => {
        this.filtered_data = apidata;
        this.reportdata = apidata;
        this.dateFilter();
        this.offerFrom(this.reportdata);
      },
      error: e => { this.reportdata = []; this.filtered_data = []; this.listFailed = pageError(e); },
    });
  }
  onNameChange(value) {
    // "All sales executives" is the empty choice: it means no filter. The filter itself is applied in filteredRows with the hall
    // and the search: done here on the loaded list, it was lost on the next tab, date search or save, while the select still
    // showed the executive (UI review, 11 Dec 2026).
    this.seleted_value = value ?? '';
  }
  /** The History tab: events before today, newest first. */
  fullhistory(id) {
    this.currentstate = id;
    this.listFailed = '';
    this.reportdata = null;
    this.searching = false;   // a date search still on its way is dropped below
    this.listCall.run(this.service.getDailyquery(id, { when: 'past' }), {
      next: (apidata: any[]) => {
        this.filtered_data = apidata;
        const today = new Date();
        today.setHours(0, 0, 0, 0); // start of today

        // An enquiry with no date yet belongs under Enquiries (GAP-12): new Date(null) is 1 Jan 1970, which kept it here.
        this.reportdata = apidata
          .filter(item => item.eventDate && new Date(item.eventDate).getTime() < today.getTime())
          .sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());
        this.offerFrom(this.reportdata);
      },
      error: e => { this.reportdata = []; this.filtered_data = []; this.listFailed = pageError(e); },
    });
  }

  filterData() {
    if (this.searching) { return; }
    // Said beside the dates, not in a pop-up. One day is a valid range (from and to are inclusive on the server).
    this.rangeError = null;
    if (!this.startDate || !this.endDate) {
      this.rangeError = 'Choose both a start and an end date.';
      return;
    }
    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    if (start > end) {
      this.rangeError = 'The start date is after the end date.';
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Remove time part for accurate comparison

    // The server finds the events in the range for this tab's status. The History tab keeps to past
    // events; the other tabs search every date, as the range search always has.
    const day = (value: any) => String(value).slice(0, 10);
    // A failed load before must not leave "could not be loaded" over the new answer; the list shows its loading state meanwhile.
    this.listFailed = '';
    this.reportdata = null;
    this.searching = true;
    this.appliedRange = { from: day(this.startDate), to: day(this.endDate) };   // also when it fails: Try again asks for the same dates
    this.remember();
    this.listCall.run(this.service.getDailyquery(this.statusid ?? 0, {
      ...this.appliedRange,
      when: this.activeTab == 'history' ? 'past' : undefined,
    }), {
      next: (apidata: any[]) => {
        this.searching = false;
        this.filtered_data = apidata;
        this.offerFrom(apidata);
        this.reportdata = [...apidata].sort((a, b) => {
          const dateA = new Date(a.eventDate);
          const dateB = new Date(b.eventDate);
          dateA.setHours(0, 0, 0, 0);
          dateB.setHours(0, 0, 0, 0);
          const isTodayA = dateA.getTime() === today.getTime();
          const isTodayB = dateB.getTime() === today.getTime();
          if (isTodayA && !isTodayB) return -1;
          if (!isTodayA && isTodayB) return 1;
          return dateA.getTime() - dateB.getTime();
        });
      },
      error: e => { this.searching = false; this.reportdata = []; this.filtered_data = []; this.listFailed = pageError(e); },
    });
  }
  /** A date search is on its way (the button waits, so it is not sent twice). */
  searching = false;
  clearFilter() {
    this.startDate = '';
    this.endDate = '';
    this.appliedRange = null;
    this.seleted_value = '';
    this.rangeError = null;
    this.search = '';
    this.hallId = null;
    this.pg.reset();
    this.setActiveTab(this.activeTab);   // stays on the tab it was on ("Clear all" on Confirmed used to jump to Enquiries)
  }
getStatus(){
  this.service.getEventStatus().subscribe((apidata)=>{

    this.statusdata =apidata;
    
},
error => {
   
   console.error('Could not load the report:', error);

})
}

onviewdeails(item,content)
{
  this.editing = item;
  this.viewdails = null;
  if (!this.perm.canEditEvents) {
    this.geteventdetails(item.eventsId);
  }
  this.modalService.open(content, { size: 'lg'});
}

/** The shared dialog saved (or sent the change for approval): close it and show the list as it is now. */
onEventSaved() {
  this.modalService.dismissAll();
  this.editing = null;
  this.reloadList();
}

/**
 * Loads again what is on screen: the date search when one ran, the History tab, or the upcoming tab. A save on the History tab or in
 * search results reloaded the upcoming list in their place, so the row just edited vanished (review N-UI-3, 13 Dec 2026).
 */
reloadList() {
  if (this.searched) { this.filterData(); }
  else if (this.activeTab == 'history') { this.fullhistory(this.statusid); }
  else { this.getreport(this.currentstate); }
}

geteventdetails(id: number) {
  // A failed load left the read-only dialog empty, with nothing to close it on but the cross: show the row it was opened from.
  this.service.getEventdetails(id).subscribe({
    next: (apidata: any) => { if (this.editing?.eventsId === id) this.viewdails = apidata; },
    error: () => { if (this.editing?.eventsId === id) this.viewdails = this.editing; },
  });
}
  /** The lines of the Excel file: this tab, the executive, hall and search filters (every matching row, not only the first page). */
  exportRows(): Record<string, XlsxCell>[] {
    const exportData = this.filteredRows.map(event => ({
      Date: event?.eventDate ? new Date(event.eventDate) : '',   // an enquiry with no date yet was exported as 01 Jan 1970
      // The same day for a booking of one day, so the column can be sorted and counted with. A booking of several days had only its
      // first day in the file, and the guests and owner on the screen were missing (REP-05).
      'Last day': event?.eventDate ? new Date(event.eventEndDate ?? event.eventDate) : '',
      Name: event?.personName,
      Guest: event?.guestName,
      Venue: Array.isArray(event?.venuelist)
        ? event.venuelist.map(v => v?.venueName).join(", ")
        : "",
      EventTime: Array.isArray(event?.eventTimeIdslist)
        ? event.eventTimeIdslist.map(et => et?.eventTimeName).join(", ")
        : "",
      Phone: event?.phonenumber,
      // The API nests this as eventType.eventTypeName; reading event.eventTypeName left
      // the whole column empty.
      // trim(): the stored names end in a line break, which would sit inside the cell.
      EventType: (event?.eventType?.eventTypeName ?? event?.eventTypeName)?.trim(),
      Guests: event?.guestCount,
      Status: statusWord(event?.eventStatusName),
      Owner: event?.ownerName?.trim(),
      FoodType: event?.eventFoodTypeName,
    }));
    // The API keeps no bump-in/bump-out times (G-41), so these columns are added only when a row actually has one: otherwise
    // every export carried two empty columns. Blank when a row has none (new Date(undefined) is an Invalid Date, which Excel
    // shows as 1/0/00).
    const rows = this.filteredRows;
    if (rows.some(e => e?.bumpIN)) { exportData.forEach((r: any, i) => r.BumpIn = rows[i]?.bumpIN ? new Date(rows[i].bumpIN) : ''); }
    if (rows.some(e => e?.bumpOUT)) { exportData.forEach((r: any, i) => r.BumpOut = rows[i]?.bumpOUT ? new Date(rows[i].bumpOUT) : ''); }
    return exportData;
  }

  async exportToExcel(): Promise<void> {
    // Written by the app's own small .xlsx writer (F9: the `xlsx` package carried advisories); the same sheet as before.
    FileSaver.saveAs(xlsxBlob([{ name: 'Events', rows: this.exportRows() }]), 'Event_Report.xlsx');
  }
  /**
   * The upcoming list: whatever is on today (a booking of several days that began earlier included) first, then the days ahead in
   * date order. Only the first day was looked at, so a booking in progress left the list on its second day (review N-FE-16 to 29).
   * An enquiry with no date yet stays too (GAP-12): it is new work, and read as 1 Jan 1970 it was dropped. The list's order (Soonest
   * first) then puts it at the top, where a date is still to be fixed.
   */
  dateFilter(){
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayOf = (value: any) => { const d = new Date(value); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const startOf = (item: any) => dayOf(item.eventDate);
    const endOf = (item: any) => Math.max(startOf(item), item.eventEndDate ? dayOf(item.eventEndDate) : startOf(item));
    const t = today.getTime();
    const onToday = this.reportdata.filter(item => startOf(item) <= t && endOf(item) >= t);
    const ahead = this.reportdata.filter(item => startOf(item) > t).sort((a, b) => startOf(a) - startOf(b));
    const undated = this.reportdata.filter(item => !item.eventDate);
    this.reportdata = [...onToday, ...ahead, ...undated];
  }

  // ---- the list: search, hall and order over the rows the tab loaded (as the executive filter always worked) ---------------------
  rangeError: string | null = null;
  /** The tab's list could not be loaded: said as such, never shown as an empty list. */
  listFailed = '';
  search = '';
  hallId: number | null = null;
  sort: 'date' | 'date-desc' | 'created' = 'date';
  /** The page of the tab's rows on screen (rows per page is the person's choice under the list). */
  pg = new ClientPage();
  private cache: { key: string; src: any[]; rows: any[] } | null = null;

  /** The tab's rows after the executive, hall and search filters, in the chosen order. */
  get filteredRows(): any[] {
    const src = this.reportdata ?? [];
    const key = [this.search.trim().toLowerCase(), this.hallId, this.seleted_value, this.sort, this.activeTab].join('|');
    if (this.cache && this.cache.src === src && this.cache.key === key) return this.cache.rows;
    const term = this.search.trim().toLowerCase();
    const executive = this.seleted_value.toLowerCase();
    let rows = src.filter((e: any) =>
      (!executive || (e.personName ?? '').toLowerCase() === executive) &&
      (!this.hallId || (e.venuelist ?? []).some((v: any) => v.venueId === this.hallId)) &&
      (!term || (e.guestName ?? '').toLowerCase().includes(term) || phoneHas(e.phonenumber, term)));
    // The order is always applied here: the server's order is not the one shown, and clearing the executive filter used to
    // bring the server's order back. "Most recent first" on History, also after a date search (REP-03), "Soonest first" elsewhere.
    const t = (v: any) => (v ? new Date(v).getTime() : 0);
    const newestFirst = this.sort === 'date-desc' || (this.sort === 'date' && this.activeTab === 'history');
    rows = [...rows].sort((a: any, b: any) =>
      this.sort === 'created' ? t(b.createdDate) - t(a.createdDate)
        : newestFirst ? t(b.eventDate) - t(a.eventDate) : t(a.eventDate) - t(b.eventDate));
    this.cache = { key, src, rows };
    return rows;
  }

  get shownRows(): any[] { return this.pg.rows(this.filteredRows); }
  get narrowed(): boolean { return !!this.search.trim() || !!this.hallId || !!this.seleted_value; }
  /** The list holds enquiries with no date yet, so its count says so (GAP-12). */
  get hasUndated(): boolean { return (this.reportdata ?? []).some((e: any) => !e.eventDate); }

  /**
   * The executives of the loaded rows, and the chosen one also when no row is theirs: their box went blank on such a tab while it still
   * filtered, so the list looked empty for no reason (REP-02). The halls likewise.
   */
  get executives(): string[] {
    const names = this.uniqueNames ?? [], chosen = this.seleted_value;
    if (!chosen) { return names; }
    const at = names.findIndex(n => n.toLowerCase() === chosen.toLowerCase());
    return at < 0 ? [...names, chosen] : names.map((n, i) => (i === at ? chosen : n));
  }

  /** The halls in the loaded rows and the chosen one, for the hall filter. */
  get halls(): { venueId: number; venueName: string }[] {
    const seen = new Map<number, string>();
    for (const e of this.reportdata ?? []) for (const v of e.venuelist ?? []) if (!seen.has(v.venueId)) seen.set(v.venueId, v.venueName);
    if (this.hallId && !seen.has(this.hallId)) { seen.set(this.hallId, this.hallNames.get(this.hallId) ?? 'Chosen hall'); }
    return [...seen].map(([venueId, venueName]) => ({ venueId, venueName })).sort((a, b) => a.venueName.localeCompare(b.venueName));
  }

  resetNarrowing(): void {
    this.search = '';
    this.hallId = null;
    this.onNameChange('');
  }
}
