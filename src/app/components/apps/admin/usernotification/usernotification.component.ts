import { ChangeDetectorRef, Component, ChangeDetectionStrategy, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import {NotificationService } from '../../../../shared/services/notification.service'
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
    selector: 'app-usernotification',
    templateUrl: './usernotification.component.html',
    styleUrls: ['./usernotification.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UsernotificationComponent implements OnInit {
  private modalService = inject(ModalService);
  private cdr = inject(ChangeDetectorRef);
  private formBuilder = inject(FormBuilder);
  private notification = inject(NotificationService);
  private perm = inject(PermissionService);
  /** The role cannot read bookings: opening a notice's booking gave a "Not allowed" pop-up (review N-UI-18). */
  get cannotSeeBookings(): boolean { return !this.perm.has('events.view'); }

  /** Page of the notifications on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  usernotificationData: any[] = [];
  viewdetails: any;
  notificationLoading = true;
  /** The list could not be loaded: say so, rather than "Nothing new". */
  notificationFailed = '';
  /** The booking behind the opened notice could not be loaded. */
  detailFailed = '';
  /** The notice whose booking is loading, so a slow answer for one opened earlier is ignored. */
  openEventId: number | null = null;


  private destroyRef = inject(DestroyRef);

  ngOnInit() {
    this.getNotificationData();
    // Read or "Mark all read" from the bell left this page showing them as new until it was opened again.
    this.notification.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.getNotificationData());
  }

  /** How many of the notices the person has not read yet. */
  get unreadCount(): number {
    return (this.usernotificationData ?? []).filter((n: any) => !n.isRead).length;
  }

  /** A notice is opened: it is read now, at once on screen and then on the server (the bell follows). */
  private markRead(item: any) {
    if (item.isRead) { return; }
    item.isRead = true;
    this.notification.markRead(item.eventNotificationsId).subscribe({ error: () => this.getNotificationData() });
  }

  markAllRead() {
    // a success announces the change (changed$), which reloads the list
    this.notification.markAllRead().subscribe({ error: () => this.getNotificationData() });
  }

  onviewdeails(val, content) {
    this.markRead(val);
    // the booking of the notice opened before stayed on screen until this one's arrived
    this.viewdetails = null;
    this.openEventId = val.eventId;
    this.modalService.open(content, { size: 'lg' });
    this.geteventdetails(val.eventId);
  }

  geteventdetails(id: number) {
    this.detailFailed = '';
    if (this.cannotSeeBookings) return;
    this.notification.getEventdetail(id).subscribe({
      next: (apidata: any) => {
        if (id !== this.openEventId) return;
        this.viewdetails = apidata;
        this.cdr.markForCheck();
      },
      error: e => {
        if (id !== this.openEventId) return;
        this.detailFailed = pageError(e);
        this.cdr.markForCheck();
      },
    });
  }

  
  getNotificationData() {
    this.notificationFailed = '';
    this.notification.getnotification().subscribe({
      next: apiData => {
        this.usernotificationData = Array.isArray(apiData) ? apiData : [];
        this.notificationLoading = false;
      },
      error: e => {
        this.notificationLoading = false;
        if (!this.usernotificationData.length) { this.notificationFailed = pageError(e); }
      },
    });
  }
}
