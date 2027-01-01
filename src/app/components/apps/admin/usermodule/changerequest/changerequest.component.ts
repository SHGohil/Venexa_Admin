import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import {ChangerequestService} from '../../../../../shared/services/changerequest.service'
import { ModalService } from 'src/app/shared/services/modal.service';
import { FormBuilder } from '@angular/forms';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from '../../../../../shared/utils/page-error';
@Component({
    selector: 'app-changerequest',
    templateUrl: './changerequest.component.html',
    styleUrls: ['./changerequest.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ChangerequestComponent implements OnInit {
  rservice = inject(ReportsService);
  private service = inject(ChangerequestService);
  private modalService = inject(ModalService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private toast = inject(ToastService);

  /** Page of the change requests on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  /** What the signed-in user may do. Drives which buttons and forms are shown. */
  public perm = inject(PermissionService);

  /** The pending queue, not the whole { pending, approved, rejected } response. */
  changerequestdata: any[] = [];
  viewdails: any;
  changedetails: any;
  isapproved: boolean;
  // changerequestdata starts as [] (not null/undefined), so the existing
  // "no data" empty-state check below was already true before the API
  // ever responded - the empty-state image showed on every load, not just
  // genuinely-empty results.
  changerequestLoading = true;
  /** The queue could not be loaded: say so, rather than "nothing waiting". */
  changerequestFailed = '';
  /** The booking as it stands could not be loaded for the comparison. */
  detailFailed = '';
  /** A decision is on its way: the buttons wait for it. */
  deciding = false;
  /** Approved or declined in the last 30 days, newest first (GAP-07): a decided request used to vanish from this screen. */
  recentDecided: any[] = [];
  recentLoading = true;
  recentFailed = '';
  /** Page of the recently decided list. */
  pgRecent = new ClientPage();
  /** The request whose booking is loading, so a slow answer for an earlier one is ignored. */
  private openRequestId: number | null = null;

  /** Names for the ids a request carries, so the comparison shows "Instagram", not 3. */
  private leadSourceNames = new Map<number, string>();
  private lostReasonNames = new Map<number, string>();
  private leadSourcesService = inject(LeadSourcesService);
  private lostReasonsService = inject(LostReasonsService);

  ngOnInit(): void {
    this.getspecialdates();
    this.loadRecent();
    if (this.perm.has('lookups.view')) {
      this.leadSourcesService.list().subscribe(list => list.forEach(s => this.leadSourceNames.set(s.leadSourceId, s.name)));
      this.lostReasonsService.list().subscribe(list => list.forEach(r => this.lostReasonNames.set(r.lostReasonId, r.name)));
    }
  }

  /** The request removes this detail from the booking (GAP-14): said in words, as an empty cell reads like nothing was asked. */
  removes(request: any, field: 'guestCount' | 'budget' | 'leadSourceId'): boolean {
    return (request?.cleared ?? []).includes(field);
  }

  sourceName(id: number | null | undefined): string {
    return id == null ? '' : this.leadSourceNames.get(id) ?? `#${id}`;
  }

  reasonName(id: number | null | undefined): string {
    return id == null ? '' : this.lostReasonNames.get(id) ?? `#${id}`;
  }

  /** A request to move the booking to another date (GAP-03), rather than an edit of its details. */
  isMove(request: any): boolean {
    return request?.kind === 'Move';
  }

  /** The calendar day of a date value, so the same day sent with or without a time compares equal. */
  day(value: string | null | undefined): string | null {
    return value ? String(value).split('T')[0] : null;
  }

  /**
   * The request carries another executive than the booking has: one filed before CHG-01 (1 Jan 2027), or the booking was given to
   * someone else since. Approving never changes the executive, so this is said rather than shown as a change.
   */
  get namesOtherExecutive(): boolean {
    const asked = this.changedetails?.personName?.trim();
    return !!asked && asked !== (this.viewdails?.personName ?? '').trim();
  }

  getspecialdates(){
    this.changerequestFailed = '';
    this.changerequestLoading = true;
    this.service.getchangerequest().subscribe({
      next: (apidata: any) => {
      // The API returns { pending, approved, rejected }, not a flat list. This
      // assigned the whole object and the template did *ngFor over it, so
      // Angular threw NG02200 ("Cannot find a differ supporting object") and
      // the screen rendered nothing.
      //
      // This screen offers Approve and Decline on every card, so it shows the
      // pending queue - a request that has already been decided must not be
      // decided again.
      this.changerequestdata = apidata?.pending ?? [];
      this.changerequestLoading = false;
      this.closeIfDecided();
      },
      error: e => {
        this.changerequestLoading = false;
        this.changerequestFailed = pageError(e);
      },
    })
  }

  /** The request a refusal was about: once the list is loaded again its dialog closes if it is no longer waiting. */
  private refusedRequestId: number | null = null;

  private closeIfDecided(): void {
    const id = this.refusedRequestId;
    this.refusedRequestId = null;
    if (id == null || id !== this.openRequestId) return;
    if (!this.changerequestdata.some(r => r.eventChangeRequestId === id)) this.modalService.dismissAll();
  }

  loadRecent(): void {
    this.recentFailed = '';
    this.recentLoading = true;
    this.service.getRecentlyDecided().subscribe({
      next: (apidata: any) => {
        // The API keeps approvals and declines apart; here they are one list, the newest decision first.
        const decided = [...(apidata?.approved ?? []), ...(apidata?.rejected ?? [])];
        this.recentDecided = decided.sort((a, b) => String(b.eventChangeDateTimeStamp ?? '').localeCompare(String(a.eventChangeDateTimeStamp ?? '')));
        this.recentLoading = false;
      },
      error: e => {
        this.recentLoading = false;
        this.recentFailed = pageError(e);
      },
    });
  }

  // Pure, template-only helpers for the Original/Requested comparison view -
  // don't touch viewdails/changedetails or any other state.
  fieldChanged(a: any, b: any): boolean {
    return (a ?? null) !== (b ?? null);
  }

  listChanged(a: any[], b: any[], key: string): boolean {
    const names = (list: any[]) => (list || []).map(x => x?.[key]).sort().join(',');
    return names(a) !== names(b);
  }

  onviewdeails(val,content)
{
  // The booking of the previous request stayed on screen (and the buttons stayed live) until this one's arrived.
  this.viewdails = null;
  this.detailFailed = '';
  this.deciding = false;
  this.changedetails = val;
  this.showAllFields = false;
  this.openRequestId = val.eventChangeRequestId;
  this.modalService.open(content, { size: 'xl'})
  this.geteventdetails(val.eventsId)
}

/**
 * The dialog opens on the fields the request changes, with who asked and when; every field is one tap away. It listed all fifteen
 * fields, the changed ones only shaded, so a one-field request read like a whole new booking (review, UI improvement 9).
 */
showAllFields = false;

/** The role cannot read bookings: opening one gave a "Not allowed" pop-up, and Approve stayed off with no reason (review N-UI-18). */
get cannotSeeBookings(): boolean { return !this.perm.has('events.view'); }

geteventdetails(id: number) {
  const requestId = this.openRequestId;
  this.detailFailed = '';
  if (this.cannotSeeBookings) return;
  this.rservice.getEventdetails(id).subscribe({
    next: (apidata: any) => {
      if (requestId !== this.openRequestId) return;
      this.viewdails = apidata;
      this.cdr.markForCheck();
    },
    error: e => {
      if (requestId !== this.openRequestId) return;
      this.detailFailed = pageError(e);
      this.cdr.markForCheck();
    },
  });
 }

 /** Approve and decline wait for the booking to be on screen: the reviewer decides on what they can see. */
 get canDecide(): boolean {
   return !!this.viewdails && !this.deciding;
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

 /**
  * Declining asks why (GAP-07): the person who asked reads the reason in the booking's notification, so they can tell the
  * customer. The reason is optional; Cancel leaves the request waiting.
  */
 decline(val: any): void {
   Swal.fire({
     icon: 'question',
     titleText: this.isMove(val) ? 'Decline this move?' : 'Decline this change request?',
     text: 'The booking stays as it is. The person who asked is told in their notifications, with your reason if you give one.',
     input: 'text',
     inputLabel: 'Reason for declining (optional)',
     inputPlaceholder: 'For example: the hall is booked that day',
     inputAttributes: { maxlength: '250' },
     showCancelButton: true,
     confirmButtonText: 'Decline',
     cancelButtonText: 'Keep it waiting',
     customClass: { confirmButton: 'ui-swal-danger' },
   }).then(answer => {
     if (!answer.isConfirmed) { return; }
     this.post(2, val, String(answer.value ?? '').trim() || null);
   });
 }

 post(id, val, declineReason: string | null = null){
if(id==1){
  this.isapproved= true;
}
else{
  
  this.isapproved= false;
}
  const obj={
    eventChangeRequestId:val.eventChangeRequestId,
    eventsId:val.eventsId,
    eventDate:val.eventDate,
    eventEndDate:val.eventEndDate,
    personName:val.personName,
    guestName:val.guestName,
    phonenumber:val.phonenumber,
    venueIds:val.venueIds,
    eventTypeId:val.eventType?.eventTypeId ?? null,   // a request with no event type made Approve throw
    eventTimeIds:val.eventTimeIds,
    eventStatusId:val.eventStatusId,
    eventFoodtypeId:val.eventFoodtypeId,
    comment:val.comment,
    createdBy:val.createdBy,
    createdDate:val.createdDate,
    modifiedBy:val.modifiedBy,
    modifiedDate:val.modifiedDate,
    isStatusgivenbyuser:val.isStatusgivenbyuser,
    bumpIN:val.bumpIN,
    bumpOUT:val.bumpOUT,
    bumpINstring:val.bumpINstring,
    bumpOUTstring:val.bumpOUTstring,
    requestedBy:val.requestedBy,
    requestedDate:val.requestedDate,
    isApproved:this.isapproved,
    declineReason: this.isapproved ? null : declineReason,
  }

  this.deciding = true;
  this.service.postChagereq(val.eventChangeRequestId,obj).subscribe(apidata=>{
    this.deciding = false;
    // Both outcomes used to report "Event Updated Successfully". A decline does
    // not update the event at all - the API leaves it untouched - so saying it
    // was updated told the reviewer the opposite of what happened.
    const move = this.isMove(val);
    this.toast.success(
      this.isapproved ? 'Approved' : 'Declined',
      this.isapproved
        ? move ? 'The booking was moved to the new date, with its run of show, tasks and payment plan.' : 'The change request was approved and the event has been updated.'
        : move ? 'The move was declined. The booking stays on its date. The person who asked has been told.' : 'The change request was declined. The event is unchanged. The person who asked has been told.',
    );
    this.modalService.dismissAll();
    this.getspecialdates();
    this.loadRecent();
    },
    
    error => {
      this.deciding = false;
      Swal.fire({
        icon: 'error',
        titleText: this.isapproved ? 'Not approved' : 'Not declined',
        text: apiErrorText(error, 'The decision could not be saved. Please try again.'),
      }).then(() => {
        // Someone else decided it (or it is gone): it stayed in the list as waiting (CHG-02, 1 Jan 2027). Another refusal, such
        // as a clash, leaves it waiting, and then the dialog stays open so it can be declined.
        if (error?.status !== 409 && error?.status !== 404) return;
        this.refusedRequestId = val.eventChangeRequestId;
        this.getspecialdates();
        this.loadRecent();
      });
    })
 }
}
