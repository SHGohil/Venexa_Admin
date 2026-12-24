import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import {TodaysqueryService} from './../../../../../shared/services/todaysquery.service'
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
    selector: 'app-todaysevents',
    templateUrl: './todaysevents.component.html',
    styleUrls: ['./todaysevents.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class TodayseventsComponent implements OnInit {
  todaysservice = inject(TodaysqueryService);
  service = inject(ReportsService);
  private modalService = inject(ModalService);
  perm = inject(PermissionService);

  /** Page of the today's bookings on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  currentDate:string;
  todaysqueriesdata: any;
  count: number;
  /** The booking shown in the detail dialog; null until its details arrive (the dialog shows a loading state meanwhile). */
  viewdails: any = null;
  showtab:boolean=true;
  todaysLoading = true;
  /** Today's list could not be loaded: say so, rather than "nothing on today". */
  todaysFailed = '';
  
  ngOnInit(): void {
    // currentDate was declared but never assigned, so the template's
    // "Today : {{currentDate}}" rendered with nothing after the colon.
    this.currentDate = this.getCurrentDateFormatted();
    this.gettodaysdata();
  }
 
  gettodaysdata(){
    this.todaysLoading = true;
    this.todaysFailed = '';

    this.todaysservice.getTodaysquerys().subscribe((apidata:[])=>{

          this.todaysqueriesdata = apidata;
          this.count = apidata?.length;
          this.todaysLoading = false;
    },
      error => {

         console.error('Could not load the events for today:', error);
         this.todaysLoading = false;
         this.todaysFailed = pageError(error);

      })
  }
  onviewdeails(val,content)
{
  this.viewdails = null;   // not the previous booking's details while this one loads
  this.modalService.open(content, { size: 'lg'})
this.geteventdetails(val.eventsId, val)
}

/** The booking being opened: a slower answer for the one opened before must not replace it. */
private detailsFor: number | null = null;

geteventdetails(id: number, row?: any) {
  this.detailsFor = id;
  // without events.view the request gave a "Not allowed" pop-up before falling back to the row (review N-UI-18)
  if (!this.perm.has('events.view')) { this.viewdails = row ?? null; return; }
  // A failed load shows what the list row already has, not a skeleton for good (as the Daily Report does).
  this.service.getEventdetails(id).subscribe({
    next: (apidata: any) => { if (this.detailsFor === id) this.viewdails = apidata; },
    error: () => { if (this.detailsFor === id) this.viewdails = row ?? null; },
  });
 }
   getCurrentDateFormatted(): string {
    const date = new Date();
    const day = date.getDate().toString().padStart(2, '0'); // Ensure day is two digits
    const monthNames = ["January", "February", "March", "April", "May", "June",
       "July", "August", "September", "October", "November", "December"
    ];
    const month = monthNames[date.getMonth()]; // Get month name
    const year = date.getFullYear();
   
    return `${day} ${month} ${year}`;
   }
}
