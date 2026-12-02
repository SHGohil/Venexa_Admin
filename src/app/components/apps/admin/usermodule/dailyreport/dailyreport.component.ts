import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { AbstractControl, FormBuilder, FormControl, FormGroup, MinLengthValidator, type ValidatorFn, Validators } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import { CalenderService } from 'src/app/shared/services/calender.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { TodaysqueryService } from 'src/app/shared/services/todaysquery.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import * as FileSaver from 'file-saver';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { LeadSource, LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReason, LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
@Component({
    selector: 'app-dailyreport',
    templateUrl: './dailyreport.component.html',
    styleUrls: ['./dailyreport.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DailyreportComponent  implements OnInit {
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
  viewdails: Object;
  eventstatusData: Object;
  form: FormGroup;
  multipleSelectedVenue: number[] = [];
  myForm: FormGroup<{ fname: FormControl<string>; }>;
  /** Row version of the event open in the edit form (see the API's optimistic concurrency). */
  editRowVersion: string | null = null;
  /** The booking open in the edit dialog (the dialog itself is <app-editevent>). */
  editing: any = null;
  specialdates: any[];
  venuedata: Object;
  loginid: any;
  roleid: any;
  eventtypedata: Object;
  eventFoodtypedata: any;
  statusdata: Object;
  status: number;
  eventTimeData: Object;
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
  /** True once a date-range search has run on this tab, so the empty message can say so. */
  searched = false;
  setActiveTab(tab: string) {
    this.activeTab = tab;
    this.searched = false;
    if (this.activeTab == "all") {
      this.statusid = 0;
      this.getreport(this.statusid)
    }
    else if (this.activeTab == "confirmed") {
      this.statusid = 2;
      this.getreport(this.statusid)
    }
    else if (this.activeTab == "tentative") {
      this.statusid = 1;
      this.getreport(this.statusid)
    } else if (this.activeTab == "history") {
      this.statusid = 0;
      this.fullhistory(this.statusid)
    }
    else {
      this.statusid = 3;
      this.getreport(this.statusid)
    }
  }
 primary_color = "#d97706";
 secondary_color = "#059669";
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
 constructor(public todaysservice : TodaysqueryService,public service : ReportsService,private calendarService: CalenderService,private eventsdata :EventDataService,private modalService: ModalService, private fb: FormBuilder , private cdr: ChangeDetectorRef , private toast: ToastService)
 {
  const currentYear = new Date().getFullYear();
  for (let i = currentYear; i <= currentYear + 5; i++) {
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
  var userdata = JSON.parse(user);
  if(userdata!=undefined){

    this.loginroleid = userdata.userdata.roleId;
  }
  this.myForm = this.fb.group({
    fname: ['']
  });
  this.getreport(0);
  this.getStatus();

this.form = this.fb.group({
  eventstatus:[''],
})
const currentYear = new Date().getFullYear()
  this.getSpecialDates(currentYear);
      this.getVenues();
      this.getType();
      this.getFoodType();  
 }  
 onchangeyear(val){
  this.getanalytics(val.target.value)
 }
  getanalytics (val){
 
    this.todaysservice.getanalytics(val).subscribe((apidata:any)=>{
      const total = apidata.open + apidata.tentative + apidata.confirmed + apidata.lost;
      var open =apidata.open;
      var tentative = apidata.tentative;
      var confirmed = apidata.confirmed;
      var lost =apidata.lost;
      this.total = apidata.total;
      this.skillStatus = {
        chart: { type: "donut", height: 300 },
        plotOptions: {
          pie: {
            donut: {
              size: "72%",
              labels: {
                show: true,
                total: { show: true, label: "Total", formatter: () => String(apidata.total) },
              },
            },
          },
        },
        series: [open, tentative, confirmed, lost],
        labels: ["Open", "Tentative", "Confirmed", "Lost"],
        legend: { show: true, position: "bottom", fontSize: "14px", fontFamily: "inherit" },
        dataLabels: { enabled: false },
        stroke: { width: 0 },
        colors: ["#6366f1", "#d97706", "#059669", "#e11d48"],
        responsive: [
          {
            breakpoint: 767,
            options: {
              title: {
                style: {
                  fontSize: "16px",
                },
              },
            },
          },
        ],
      };
      if (total > 0) {
        this.data = {
          chartType: 'PieChart',
          dataTable: [
            ['Task', 'Count'],
            ['Open' + ` (${open})`, open],
            ['Tentative' + ` (${tentative})`, tentative],
            ['Confirmed' + ` (${confirmed})`, confirmed],
            ['Lost' + ` (${lost})`, lost],
          ],
          options: {
            is3D: true,
            width: '100%',
            height: 400,
            colors: ["#6366f1", "#d97706", "#059669", "#e11d48"],
            backgroundColor: 'transparent'
          },
        };
      } else {
        this.data = {
          chartType: 'PieChart',
          dataTable: [
            ['Task', 'Count'],
            ['No Data Available', 1],
          ],
          options: {
            is3D: true,
            width: '100%',
            height: 400,
            colors: ["rgba(127,127,127,0.35)"],
            backgroundColor: 'transparent'
          },
        };
      }

      this.tentativepercentage= {
        chart: {
          height: 70,
          type: "bar",
          stacked: true,
          sparkline: {
            enabled: true,
          },
        },
        plotOptions: {
          bar: {
            horizontal: true,
            barHeight: "15%",
            colors: {
              backgroundBarColors: [this.primary_color],
              backgroundBarOpacity: 0.2,
            },
          },
        },
        colors: [this.primary_color],
        stroke: {
          width: 0,
        },
        fill: {
          colors: [this.primary_color],
          type: "gradient",
          gradient: {
            gradientToColors: [this.primary_color],
          },
        },
        series: [
          {
            name: "Process 1",
            data: [apidata.tentativePercentage],
          },
        ],
        title: {
          floating: true,
          offsetX: -10,
          offsetY: 5,
          text: "Tentative"+` (${tentative})`,
          style: {
            fontSize: "18px",
            fontFamily: "Roboto, sans-serif",
            fontWeight: 500,
          },
        },
        subtitle: {
          floating: true,
          align: "right",
          offsetY: 0,
          text: `${apidata.tentativePercentage}`+"%",
          style: {
            fontSize: "14px",
          },
        },
        tooltip: {
          enabled: false,
        },
        xaxis: {
          categories: ["Packed"],
        },
        yaxis: {
          max: 100,
        },
        responsive: [
          {
            breakpoint: 767,
            options: {
              title: {
                style: {
                  fontSize: "16px",
                },
              },
            },
          },
        ],
      };

      this.confirmedPercentage={
        chart: {
          height: 70,
          type: "bar",
          stacked: true,
          sparkline: {
            enabled: true,
          },
        },
        plotOptions: {
          bar: {
            horizontal: true,
            barHeight: "15%",
            colors: {
              backgroundBarColors: [this.secondary_color],
              backgroundBarOpacity: 0.2,
              backgroundBarRadius: 10,
            },
          },
        },
        colors: [this.secondary_color],
        stroke: {
          width: 0,
        },
        series: [
          {
            name: "Confirmed",
            data: [apidata.confirmedPercentage],
          },
        ],
        title: {
          floating: true,
          offsetX: -10,
          offsetY: 5,
          text: "Confirmed" +` (${confirmed})`,
          style: {
            fontSize: "18px",
            fontFamily: "Roboto, sans-serif",
            fontWeight: 500,
          },
        },
        subtitle: {
          floating: true,
          align: "right",
          offsetY: 0,
          text: `${apidata.confirmedPercentage}`+"%",
          style: {
            fontSize: "14px",
          },
        },
        tooltip: {
          enabled: false,
        },
        xaxis: {
          categories: ["Process 2"],
        },
        yaxis: {
          max: 100,
        },
        fill: {
          colors: [this.secondary_color],
          type: "gradient",
          gradient: {
            inverseColors: false,
            gradientToColors: [this.secondary_color],
          },
        },
        responsive: [
          {
            breakpoint: 767,
            options: {
              title: {
                style: {
                  fontSize: "16px",
                },
              },
            },
          },
        ],
      };

      this.lostPercentage = {
        chart: {
          height: 70,
          type: "bar",
          stacked: true,
          sparkline: {
            enabled: true,
          },
        },
        plotOptions: {
          bar: {
            horizontal: true,
            barHeight: "15%",
            colors: {
              backgroundBarColors: ["#e11d48"],
              backgroundBarOpacity: 0.2,
              backgroundBarRadius: 10,
            },
          },
        },
        colors: ["#e11d48"],
        stroke: {
          width: 0,
        },
        series: [
          {
            name: "Lost",
            data: [apidata.lostPercentage],
          },
        ],
        fill: {
          colors: ["#e11d48"],
          type: "gradient",
          gradient: {
            gradientToColors: ["#e11d48"],
          },
        },
        title: {
          floating: true,
          offsetX: -10,
          offsetY: 5,
          text: "Lost"+` (${lost})`,
          style: {
            fontSize: "18px",
            fontFamily: "Roboto, sans-serif",
            fontWeight: 500,
          },
        },
        subtitle: {
          floating: true,
          align: "right",
          offsetY: 0,
          text: `${apidata.lostPercentage}`+"%",
          style: {
            fontSize: "14px",
          },
        },
        tooltip: {
          enabled: false,
        },
        xaxis: {
          categories: ["Reach Station"],
        },
        yaxis: {
          max: 100,
        },
        responsive: [
          {
            breakpoint: 767,
            options: {
              title: {
                style: {
                  fontSize: "16px",
                },
              },
            },
          },
        ],
      };

      this.openpercentage= {
        chart: {
          height: 70,
          type: "bar",
          stacked: true,
          sparkline: {
            enabled: true,
          },
        },
        plotOptions: {
          bar: {
            horizontal: true,
            barHeight: "15%",
            colors: {
              backgroundBarColors: ["#6366f1"],
              backgroundBarOpacity: 0.2,
              backgroundBarRadius: 10,
            },
          },
        },
        colors: ["#6366f1"],
        stroke: {
          width: 0,
        },
        series: [
          {
            name: "Open",
            data: [apidata.openPercentage],
          },
        ],
        fill: {
          colors: ["#6366f1"],
          type: "gradient",
          gradient: {
            gradientToColors: ["#6366f1"],
          },
        },
        title: {
          floating: true,
          offsetX: -10,
          offsetY: 5,
          text: "Open"+` (${open})`,
          style: {
            fontSize: "18px",
            fontFamily: "Roboto, sans-serif",
            fontWeight: 500,
          },
        },
        subtitle: {
          floating: true,
          align: "right",
          offsetY: 0,
          text: `${apidata.openPercentage}`+"%",
          style: {
            fontSize: "14px",
          },
        },
        tooltip: {
          enabled: false,
        },
        xaxis: {
          categories: ["Out for delivery"],
        },
        yaxis: {
          max: 100,
        },
        responsive: [
          {
            breakpoint: 767,
            options: {
              title: {
                style: {
                  fontSize: "16px",
                },
              },
            },
          },
        ],
      };
      this.cdr.detectChanges();
    })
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

  /** An upcoming-events tab. The API returns only this status (0 = Open) and only today onwards. */
  getreport(id){
    this.currentstate = id;
    this.service.getDailyquery(id, { when: 'upcoming' }).subscribe({
      next: (apidata: any[]) => {
        this.filtered_data = apidata;
        this.reportdata = apidata;
        this.dateFilter();
        this.uniqueNames = this.uniqueExecutives(this.reportdata);
      },
      error: (error) => {
        console.error('Could not load the report:', error);
      },
    });
  }
  onNameChange(value) {
    this.seleted_value=value;
    // "All sales executives" is the empty choice: it means no filter (it used to keep only events with no executive, i.e. none).
    this.reportdata = !this.seleted_value
      ? this.filtered_data
      : this.filtered_data.filter((report) => report.personName === this.seleted_value);
  }
  /** The History tab: events before today, newest first. */
  fullhistory(id) {
    this.currentstate = id;
    this.service.getDailyquery(id, { when: 'past' }).subscribe({
      next: (apidata: any[]) => {
        this.filtered_data = apidata;
        const today = new Date();
        today.setHours(0, 0, 0, 0); // start of today

        this.reportdata = apidata
          .filter(item => new Date(item.eventDate).getTime() < today.getTime())
          .sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());
        this.uniqueNames = this.uniqueExecutives(this.reportdata);
      },
      error: (error) => {
        console.error('Could not load the report:', error);
      },
    });
  }

  filterData() {
     this.seleted_value='';
    if (!this.startDate || !this.endDate) {
      Swal.fire({
        icon: 'warning',
        title: 'Oops...',
        text: 'Please select both start and end dates.',
      });
      return;
    }
    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    if (start.toDateString() === end.toDateString()) {
       Swal.fire({
        icon: 'warning',
        title: 'Oops...',
        text: 'Start date and end date cannot be the same.',
      });
      return;
    }
    if (start > end) {
       Swal.fire({
        icon: 'warning',
        title: 'Oops...',
        text: 'Start date cannot be after end date.',
      });
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Remove time part for accurate comparison

    // The server finds the events in the range for this tab's status. The History tab keeps to past
    // events; the other tabs search every date, as the range search always has.
    const day = (value: any) => String(value).slice(0, 10);
    this.service.getDailyquery(this.statusid ?? 0, {
      from: day(this.startDate),
      to: day(this.endDate),
      when: this.activeTab == 'history' ? 'past' : undefined,
    }).subscribe({
      next: (apidata: any[]) => {
        this.filtered_data = apidata;
        this.searched = true;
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
      error: (error) => {
        console.error('Could not search the report:', error);
      },
    });
  }
  clearFilter() {
    this.startDate = '';
    this.endDate = '';
    this.seleted_value = '';
    this.setActiveTab('all');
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
  this.getreport(this.currentstate);
}

geteventdetails(id: number) {
  this.service.getEventdetails(id).subscribe((apidata: any) => {
    this.viewdails = apidata;
  });
}
  exportToExcel(): void {
    const exportData = this.reportdata.map(event => ({
      Date:new Date(event?.eventDate),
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
      Status: event?.eventStatusName,
      FoodType: event?.eventFoodTypeName,
      // Blank when there is no value: new Date(undefined) is an Invalid Date, which
      // Excel shows as 1/0/00 in every row.
      BumpIn: event?.bumpIN ? new Date(event.bumpIN) : '',
      BumpOut: event?.bumpOUT ? new Date(event.bumpOUT) : ''
    }));

    const worksheet: XLSX.WorkSheet = XLSX.utils.json_to_sheet(exportData);
    const workbook: XLSX.WorkBook = {
      Sheets: { 'Events': worksheet },
      SheetNames: ['Events']
    };

    const excelBuffer: any = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const data: Blob = new Blob([excelBuffer], { type: 'application/octet-stream' });
    FileSaver.saveAs(data, 'Event_Report.xlsx');
  }
  dateFilter(){
     const today = new Date();
today.setHours(0, 0, 0, 0); // Normalize today's date

const currentMonth = today.getMonth();
const currentYear = today.getFullYear();

// Group 1: Today
const todayRecords = this.reportdata
  .filter(item => {
    const eventDate = new Date(item.eventDate);
    eventDate.setHours(0, 0, 0, 0);
    return eventDate.getTime() === today.getTime();
  });

// Group 2: Future dates in this month (after today)
const futureThisMonth = this.reportdata
  .filter(item => {
    const eventDate = new Date(item.eventDate);
    eventDate.setHours(0, 0, 0, 0);
    return (
      eventDate > today &&
      eventDate.getMonth() === currentMonth &&
      eventDate.getFullYear() === currentYear
    );
  })
  .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());

// Group 3: Future months
const futureOtherMonths = this.reportdata
  .filter(item => {
    const eventDate = new Date(item.eventDate);
    eventDate.setHours(0, 0, 0, 0);
    return (
      eventDate > today &&
      (eventDate.getMonth() !== currentMonth || eventDate.getFullYear() !== currentYear)
    );
  })
  .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());

// Combine all: Today first, then rest
this.reportdata = [...todayRecords, ...futureThisMonth, ...futureOtherMonths];

  }
}
