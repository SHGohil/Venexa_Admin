import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, timer } from 'rxjs';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { noticeTime } from 'src/app/shared/utils/notice-time';
import { NotificationService } from '../../../../../shared/services/notification.service';

/** How many notices the bell's panel lists (the Notifications page has them all). */
const SHOWN = 5;

@Component({
    selector: 'app-notification',
    templateUrl: './notification.component.html',
    styleUrls: ['./notification.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NotificationComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private notification = inject(NotificationService);
  perm = inject(PermissionService);

  /** How many notices the person has not read: the number on the bell. */
  unreadCount = 0;
  /** The newest few, listed in the panel. */
  recent: any[] = [];
  /** A notice links to its booking only for someone who may open bookings. */
  canOpenBookings = false;

  readonly when = noticeTime;

  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private lastLoad = 0;

  ngOnInit() {
    // The bell is only drawn for roles that may read notifications; asking anyway would be a 403.
    if (!this.perm.has('notifications.view')) { return; }
    this.canOpenBookings = this.perm.has('events.view');
    this.load();

    // It used to be loaded once and never again ("Nothing new" while the API held 72 notices). Now: every two minutes while the page is
    // in view, when the person goes to another page or returns to this tab (at most every 30 seconds), when the panel is opened
    // (at most every 5 seconds) and whenever something is marked read, here or on the Notifications page.
    timer(120_000, 120_000).pipe(filter(() => !document.hidden), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadIfOlderThan(30_000));
    fromEvent(document, 'visibilitychange').pipe(filter(() => !document.hidden), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadIfOlderThan(30_000));
    this.notification.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  /** The panel is being opened: show what has arrived since the last look. */
  opened() { this.loadIfOlderThan(5_000); }

  private loadIfOlderThan(ms: number) {
    if (Date.now() - this.lastLoad > ms) { this.load(); }
  }

  load() {
    this.lastLoad = Date.now();
    // R-48: only the count and the newest few travel, not the whole week's list on every poll
    this.notification.summary(SHOWN).subscribe({
      next: s => {
        this.unreadCount = s?.unread ?? 0;
        this.recent = Array.isArray(s?.items) ? s.items : [];
        this.cdr.markForCheck();
      },
      error: error => console.error('Error fetching notifications:', error),
    });
  }

  /** One notice was opened: it is read now, at once on screen and then on the server. */
  read(item: any) {
    if (item.isRead) { return; }
    item.isRead = true;
    this.unreadCount = Math.max(0, this.unreadCount - 1);
    this.notification.markRead(item.eventNotificationsId).subscribe({ error: () => this.load() });
  }

  markAllRead() {
    this.notification.markAllRead().subscribe({ error: () => this.load() });
  }
}
