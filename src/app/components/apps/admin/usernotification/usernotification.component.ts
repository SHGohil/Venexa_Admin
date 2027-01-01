import { ChangeDetectorRef, Component, ChangeDetectionStrategy, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import {NotificationService } from '../../../../shared/services/notification.service'
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { Latest } from 'src/app/shared/utils/latest';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { noticeTime } from 'src/app/shared/utils/notice-time';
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
  private notification = inject(NotificationService);
  private perm = inject(PermissionService);
  /** The role cannot read bookings: opening a notice's booking gave a "Not allowed" pop-up (review N-UI-18). */
  get cannotSeeBookings(): boolean { return !this.perm.has('events.view'); }

  /** The page on screen, from the API; its number stays in the address, for Back from a booking. */
  pg = new ClientPage();
  total = 0;
  /** How many of all the notices the person has not read yet. */
  unreadCount = 0;
  private readonly address = new ListAddress();
  private readonly list = new Latest();
  readonly when = noticeTime;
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
    this.pg.page = this.address.page;
    this.getNotificationData();
    // Read or "Mark all read" from the bell left this page showing them as new until it was opened again.
    this.notification.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.getNotificationData());
  }

  /** A notice is opened: it is read now, at once on screen and then on the server (the bell follows). */
  private markRead(item: any) {
    if (item.isRead) { return; }
    item.isRead = true;
    this.unreadCount = Math.max(0, this.unreadCount - 1);
    this.notification.markRead(item.eventNotificationsId).subscribe({ error: () => this.getNotificationData() });
  }

  markAllRead() {
    // a success announces the change (changed$), which reloads the list
    this.notification.markAllRead().subscribe({ error: () => this.getNotificationData() });
  }

  onviewdeails(val, content) {
    this.markRead(val);
    if (!val.eventId) { return; }   // a notice that belongs to no booking has nothing to open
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

  turn(page: number) {
    this.pg.page = page;
    this.getNotificationData(true);
  }

  size(rows: number) {
    this.pg.setSize(rows);
    this.getNotificationData();
  }

  getNotificationData(toTop = false) {
    this.notificationFailed = '';
    this.address.remember({ page: this.pg.page }, toTop);
    this.list.run(forkJoin([this.notification.getnotification(this.pg.page, this.pg.size), this.notification.summary(1)]), {
      next: ([shown, bell]) => {
        // reading the last notices of a page can leave it empty: the last page there is is shown instead
        if (!shown.items.length && shown.total && this.pg.page > 1) {
          this.pg.page = Math.min(this.pg.page - 1, Math.ceil(shown.total / this.pg.size));
          this.getNotificationData();
          return;
        }
        this.usernotificationData = shown.items;
        this.total = shown.total;
        this.unreadCount = bell.unread;
        this.notificationLoading = false;
        this.cdr.markForCheck();
      },
      error: e => {
        this.notificationLoading = false;
        if (!this.usernotificationData.length) { this.notificationFailed = pageError(e); }
      },
    });
  }
}
