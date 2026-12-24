import { ChangeDetectorRef, Component, DestroyRef, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { pageError } from 'src/app/shared/utils/page-error';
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
  readonly perm = inject(PermissionService);
  private readonly eventData = inject(EventDataService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Upcoming first (soonest date at the top), or Past (most recent first), with a guest search, a hall and a date range, all done
   * by the server so paging stays right. The list showed the furthest date first, with nothing to narrow it (review, UI improvement 5).
   */
  when: 'upcoming' | 'past' = 'upcoming';
  search = '';
  hallId: number | null = null;
  from = '';
  to = '';
  halls: { venueId: number; venueName: string }[] = [];
  private readonly typed$ = new Subject<void>();
  private readonly list = new Latest();

  get narrowed(): boolean { return !!this.search.trim() || !!this.hallId || !!this.from || !!this.to; }

  setWhen(when: 'upcoming' | 'past'): void { this.when = when; this.load(1); }
  onSearch(value: string): void { this.search = value; this.typed$.next(); }
  clearFilters(): void { this.search = ''; this.hallId = null; this.from = ''; this.to = ''; this.load(1); }

  reportdata: any[] = [];
  /** The booking shown in the detail dialog; null until its details arrive (the dialog shows a loading state meanwhile). */
  viewdails: any = null;
  reportLoading = true;
  /** The list could not be loaded: say so, rather than "no confirmed bookings". Cleared when an answer arrives, so a retry keeps it on screen meanwhile. */
  reportFailed = '';
  total = 0;
  page = 1;
  loadingMore = false;
  pageSize = savedPageSize();
 
  ngOnInit()
  {
   this.typed$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
   // the hall list is a reference list (lookups.view); without it the hall filter is not offered
   if (this.perm.has('lookups.view')) {
     this.eventData.getvenue().subscribe({ next: (v: any) => { this.halls = (v ?? []).filter((h: any) => h.isActive !== false); }, error: () => {} });
   }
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
    this.list.run(this.service.getEventsPage(2, page, this.pageSize, {
      when: this.when, order: this.when === 'upcoming' ? 'soonest' : 'newest',
      search: this.search.trim(), venueId: this.hallId, from: this.from, to: this.to,
    }), {
      next: ({ items, total }) => {
        this.reportdata = items;
        this.total = total;
        this.page = page;
        this.reportLoading = false;
        this.reportFailed = '';
        this.loadingMore = false;
      },
      error: e => {
        this.reportLoading = false;
        this.reportFailed = pageError(e);
        this.loadingMore = false;
      }
    });
  }
}
