import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ModalService } from 'src/app/shared/services/modal.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
@Component({
    selector: 'app-confirmedevents',
    templateUrl: './confirmedevents.component.html',
    styleUrls: ['./confirmedevents.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConfirmedeventsComponent implements OnInit {
  service = inject(ReportsService);
  private cdr = inject(ChangeDetectorRef);
  private modalService = inject(ModalService);

  reportdata: any[] = [];
  /** The booking shown in the detail dialog; null until its details arrive (the dialog shows a loading state meanwhile). */
  viewdails: any = null;
  reportLoading = true;
  /** The list could not be loaded: say so, rather than "no confirmed bookings". Cleared when an answer arrives, so a retry keeps it on screen meanwhile. */
  reportFailed = false;
  total = 0;
  page = 1;
  loadingMore = false;
  pageSize = savedPageSize();
 
  ngOnInit()
  {
   this.load(1);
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
  // A failed load shows what the list row already has, not a skeleton for good (as the Daily Report does).
  this.service.getEventdetails(id).subscribe({
    next: (apidata: any) => { if (this.detailsFor === id) this.viewdails = apidata; },
    error: () => { if (this.detailsFor === id) this.viewdails = row ?? null; },
  });
 }
  /** Loads one page of confirmed events (the server pages them; the total comes from X-Total-Count). */
  load(page = 1){
    this.loadingMore = true;
    this.service.getEventsPage(2, page, this.pageSize).subscribe({
      next: ({ items, total }) => {
        this.reportdata = items;
        this.total = total;
        this.page = page;
        this.reportLoading = false;
        this.reportFailed = false;
        this.loadingMore = false;
      },
      error: () => {
        this.reportLoading = false;
        this.reportFailed = true;
        this.loadingMore = false;
      }
    });
  }
}
