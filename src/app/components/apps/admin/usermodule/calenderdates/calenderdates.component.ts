import { ChangeDetectorRef, Component, ElementRef, Input, OnInit, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Observable, map, of } from 'rxjs';
import {CalenderService} from '../../../../../shared/services/calender.service'
import {EventDataService} from '../../../../../shared/services/event-data.service'
import { ModalService } from 'src/app/shared/services/modal.service';
import Swal from 'sweetalert2';
import { ReportsService } from '../../../../../shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReason, LostReasonsService } from 'src/app/shared/services/lost-reasons.service';

@Component({
    selector: 'app-calenderdates',
    templateUrl: './calenderdates.component.html',
    styleUrls: ['./calenderdates.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CalenderdatesComponent implements OnInit {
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


 
  owlcarousel3Options = {
    center: true,
    items: 4,
    lazyLoad: true,
    loop: true,
    margin: 10,
    nav: false,
    responsive: {
      0: {
        items: 1
      },
      576: {
        items: 1
      },
      768: {
        items: 2
      },
      992: {
        items: 3
      }
    }
  }





  calendarData: any;
  specialdates: Object;
  oneeventdata: any;
  clickedMonth: any;
  venuedata$: Observable<any[]>;
  eventtypedata: Object;
  eventtimedata: Object;
  venuedata: Object;
  name: string;
  containerHeight = 50;
  typeata$: Observable<{ label: any; value: any; }[]>;
  statusdata: Object;
  eventFoodtypedata: Object;
  showevents: boolean = false;
  
  
  
  /** Row version of the event open in the edit form (see the API's optimistic concurrency). */
  editRowVersion: string | null = null;
  /** The booking open in the edit dialog (the dialog itself is <app-editevent>). */
  editing: any = null;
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

  onecalendarData: Object;
  eventdatedata: any=[];
  currentdateselected: any;
  years: number[] = [];
  constructor(private fb:FormBuilder,public service : ReportsService, private calendarService: CalenderService,private modalService: ModalService,private cdr: ChangeDetectorRef,private formBuilder : FormBuilder,private eventsdata :EventDataService,private toast: ToastService) 
  {
    // Last year to five years ahead: the arrows now go back past January, so last December must be reachable.
    const currentYear = new Date().getFullYear();
    for (let i = currentYear - 1; i <= currentYear + 5; i++) {
      this.years.push(i);
      
    }

    const currentDate = new Date();
const currentMonth = currentDate.getMonth(); // Note: getMonth() returns a zero-based index (0 for January, 1 for February, etc.)
this.selectedIndex = this.months.indexOf(this.months[currentMonth]);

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
    var userdata = JSON.parse(user);
    if(userdata!=undefined){

      this.loginroleid = userdata.userdata.roleId;
    }
    this.myForm = this.fb.group({
      fname: ['']
    });
  
    this.toggleSelection(this.selectedIndex);
      this.currentYear = new Date().getFullYear()
      var date = new Date();
// Convert the date to a string in ISO format
var isoString = date.toISOString();

var formattedDate  = isoString.slice(0, 10)+'T00:00:00';
      this.getoncedatedata(formattedDate)
      this.getSpecialDates(this.currentYear);
      this.getcalenderdata(this.currentYear);
      this.getVenues();
      this.getType();
      this.getStatus();
      this.getFoodType(); 
      this.currentMonth(); 
  }

  onchangeyear(val){
    this.show(Number(val.target.value), this.currentMonthIndex);
  }
  currentMonth() {

   var month = this.selectedIndex+1;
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
  this.calendarService.onecalenderdates(this.currentYear, this.currentMonthIndex + 1).subscribe(data => {
    this.onecalendarData = data;
  });
}
getonecaledetdata(month){
  this.calendarService.onecalenderdates(this.currentYear,month).subscribe(data => {
    this.onecalendarData = data;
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
    const yearChanged = y !== Number(this.currentYear);
    this.currentYear = y;
    this.currentMonthIndex = m;
    this.selectedIndex = m;
    if (yearChanged) this.getSpecialDates(y);
    this.getonecaledetdata(m + 1);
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
    let user;
  if (typeof window !== 'undefined' && window.localStorage) {
   user = localStorage.getItem('user');
  }
  var userdata = JSON.parse(user);
  this.loginid = userdata.userdata.userId;
  this.roleid = userdata.userdata.roleId;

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
  
  getSpecialDates(id: number) {
    
    this.calendarService.specialdates().subscribe((data: any) => { // Assuming data is an array
      this.specialdates = data.filter(c => c.year === id);
    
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
  cellStatus(day: any, venue: any): 'confirmed' | 'tentative' | 'open' | 'lost' | null {
    const here = (day.events ?? []).filter((e: any) => (e.venuelist ?? []).some((v: any) => v.venueId === venue.venueId));
    if (!here.length) return null;
    if (here.some((e: any) => e.eventStatusId == 2)) return 'confirmed';
    if (here.some((e: any) => e.eventStatusId == 1)) return 'tentative';
    if (here.some((e: any) => e.eventStatusId == 0 || e.eventStatusId == null)) return 'open';
    if (here.some((e: any) => e.eventStatusId == 3)) return 'lost';
    return 'tentative';
  }

  /** What a cell says to a screen reader: the venue, the day and what is booked. */
  cellLabel(day: any, venue: any): string {
    const status = this.cellStatus(day, venue);
    const when = `${day.weekDay ?? ''} ${this.getFormattedDate(day.date)}`.trim();
    const what = status === 'confirmed' ? 'confirmed booking' : status === 'tentative' ? 'held' : status === 'open' ? 'enquiry' : status === 'lost' ? 'lost enquiry' : 'nothing booked';
    return `${venue.venueName}, ${when}: ${what}`;
  }

  getCellStyle(day: any, venue: any): any {
    if (!day.events || day.events.length === 0) {
      return null;          
    } else {
      const event = day.events.find((event:any) => event.venuelist.some((venueItem:any) => venueItem.venueId === venue.venueId ));
      if (event) {
        const hasStatusId2 = day.events.find((event:any) => event.venuelist.some((venueItem:any) => venueItem.venueId === venue.venueId )&&event.eventStatusId==2);
        const hasStatusId1 = day.events.find((event:any) => event.venuelist.some((venueItem:any) => venueItem.venueId === venue.venueId )&&event.eventStatusId==1);
        const hasStatusId3 = day.events.find((event:any) => event.venuelist.some((venueItem:any) => venueItem.venueId === venue.venueId )&&event.eventStatusId==0);
        const hasStatusId4 = day.events.find((event:any) => event.venuelist.some((venueItem:any) => venueItem.venueId === venue.venueId )&&event.eventStatusId==3);

  if (!hasStatusId2&&!hasStatusId1&&!hasStatusId3&&!hasStatusId4) {
    switch (event.eventStatusId) {
      case 0:
      case null: 
        return {'background-color': '#6366f1'}; 
      case 1:
        return {'background-color': '#d97706'};
      case 2:
        return {'background-color': '#059669'};
      case 3:
        return {'background-color': '#e11d48'};
      default:  
        return {'background-color': '#d97706'};
    }
  }
  else if(hasStatusId2){
    return {'background-color': '#059669'};
  }

 else if(hasStatusId1){
    return {'background-color': '#d97706'};
  }
  else if(hasStatusId3){
    return {'background-color': '#6366f1'}; 
  }
  else if(hasStatusId4){
    return {'background-color': '#e11d48'};
  }
  else{
    switch (event.eventStatusId) {
      case 0:
      case null: 
        return {'background-color': '#6366f1'}; 
      case 1:
        return {'background-color': '#d97706'};
      case 2:
        return {'background-color': '#059669'};
      case 3:
        return {'background-color': '#e11d48'};
      default:  
        return {'background-color': '#d97706'};
    }
  }
      } else {
        return null; 
      }
    }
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

  /** The shared dialog saved (or sent the change for approval): close it and redraw the calendar and the day's list. */
  onEventSaved() {
    this.modalService.dismissAll();
    this.editing = null;
    this.getcalenderdata(new Date().getFullYear());
    this.refreshDisplayedMonth();
    this.getoncedatedata(this.currentdateselected);
  }

  geteventdetails(id: number) {
    this.service.getEventdetails(id).subscribe((apidata: any) => {
      this.viewdails = apidata;
    });
  }

  /** The day of the month as two digits, for the grid's date headers. */
  getFormattedDate(date: string): string {
    const day = new Date(date).getDate();
    return day.toString().padStart(2, '0');
  }
  onclickdata(day,name) {
    this.showedit=false;
   var date = day.date;
   this.currentdateselected = date;
   this.getoncedatedata(date);
   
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
 
  getoncedatedata(date){
    this.calendarService.currentdateevents(date).subscribe((apidata=[])=>{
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
     
      
      
    })
  }
  trackByEventsId(index: number, item: any): number {
    return item.eventsId;
  }

  //Options
  // owlcarousel1Options = {
  //   loop: true,
  //   margin: 10,
  //   lazyLoad: true,
  //   nav: false,
  //   responsive: {
  //     0: {
  //       items: 1
  //     },
  //     600: {
  //       items: 3
  //     },
  //     1000: {
  //       items: 5
  //     }
  //   }
  // };

  owlcarousel1Options = {
    items: 6, // Display six items per slide
    loop: true, // Loop back to the first slide after the last one
    autoplay: false, // Disable autoplay if not needed
    autoplayTimeout: 0, // Set to 0 to disable automatic transition
    autoplayHoverPause: false, // Disable pausing on hover if not needed
    responsive: [
      {
        breakpoint: 1024,
        items: 6
      },
      {
        breakpoint: 768,
        items: 4
      },
      {
        breakpoint: 480,
        items: 2
      }
    ]
  };
  
  
  noofdays(val: string): number {
    const today = new Date();
    const date = new Date(val);
  
    // Calculate the difference in milliseconds
    const differenceMs = today.getTime() - date.getTime();
  
    // Convert milliseconds to days
    const days = Math.ceil(differenceMs / (1000 * 60 * 60 * 24));
  
    return days;
  }
  
}