import { ChangeDetectorRef, Component, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import {NotificationService } from '../../../../shared/services/notification.service'
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
@Component({
    selector: 'app-usernotification',
    templateUrl: './usernotification.component.html',
    styleUrls: ['./usernotification.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UsernotificationComponent {
  /** Page of the notifications on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  usernotificationData: any[] = [];
  viewdetails: any;
  notificationLoading = true;
 
 
  constructor( private modalService: ModalService,private cdr: ChangeDetectorRef,private formBuilder : FormBuilder,private notification :NotificationService) {}


  ngOnInit() {
    this.getNotificationData();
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
    this.notification.markAllRead().subscribe({ next: () => this.getNotificationData(), error: () => this.getNotificationData() });
  }

  onviewdeails(val, content) { 
    this.markRead(val);
    this.modalService.open(content, { size: 'lg' }); 
    this.geteventdetails(val.eventId, content);
   }
   
  


   geteventdetails(id: number,content) {
    this.notification.getEventdetail(id).subscribe((apidata: any) => {
      this.viewdetails = apidata;
    });
   }

  
  getNotificationData() {
    this.notification.getnotification().subscribe(
       apiData => {
         this.usernotificationData = Array.isArray(apiData) ? apiData : [];
         this.notificationLoading = false;
       },
       error => {
         console.error("Error fetching notifications:", error);
         this.notificationLoading = false;
       }
    );
   }
}
