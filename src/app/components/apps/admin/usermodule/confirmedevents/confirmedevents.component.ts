import { ChangeDetectorRef, Component, DestroyRef, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { ListAddress } from 'src/app/shared/utils/list-address';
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
  private readonly address = new ListAddress();

  get narrowed(): boolean { return !!this.search.trim() || !!this.hallId || !!this.from || !!this.to; }

  /** The dates are the wrong way round: it is said at the dates and nothing is asked. The list said "nothing matches" instead (CONF-03, 1 Jan 2027). */
  get datesWrong(): boolean { return !!this.from && !!this.to && this.to < this.from; }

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
   this.when = this.address.text('tab') === 'past' ? 'past' : 'upcoming';
   this.search = this.address.text('q');
   this.hallId = Number(this.address.text('hall')) || null;
   this.from = this.address.day('from');
   this.to = this.address.day('to');
   this.typed$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
   // the hall list is a reference list (lookups.view); without it the hall filter is not offered
   if (this.perm.has('lookups.view')) {
     this.eventData.getvenue().subscribe({ next: (v: any) => { this.halls = (v ?? []).filter((h: any) => h.isActive !== false); }, error: () => {} });
   }
   this.load(this.address.page);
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
    this.page = page;
    this.address.remember({ tab: this.when === 'past' ? 'past' : null, q: this.search.trim(), hall: this.hallId, from: this.from, to: this.to, page });
    if (this.datesWrong) {
      this.list.stop();
      this.loadingMore = false;
      this.reportLoading = true;   // the rows on screen were for other dates: once these are put right the list loads afresh
      return;
    }
    this.list.run(this.service.getEventsPage(2, page, this.pageSize, {
      when: this.when, order: this.when === 'upcoming' ? 'soonest' : 'newest',
      search: this.search.trim(), venueId: this.hallId, from: this.from, to: this.to,
    }), {
      next: ({ items, total }) => {
        const last = Math.max(1, Math.ceil(total / this.pageSize));
        if (page > last) { this.load(last); return; }   // the address names a page that is no longer there
        this.reportdata = items;
        this.total = total;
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
