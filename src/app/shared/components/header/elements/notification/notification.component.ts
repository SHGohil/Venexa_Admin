import { ChangeDetectorRef, Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import {NotificationService} from '../../../../../shared/services/notification.service'
@Component({
    selector: 'app-notification',
    templateUrl: './notification.component.html',
    styleUrls: ['./notification.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NotificationComponent {

  public openNotification: boolean = false;
  notificationData: any;
  notificationCount: any;
  firstFourNotifications: any;


  constructor( private modalService: ModalService,private cdr: ChangeDetectorRef,private formBuilder : FormBuilder,private notification: NotificationService, public perm: PermissionService) {}


  ngOnInit() {
    // The bell is only drawn for roles that may read notifications; asking anyway would be a 403.
    if (this.perm.has('notifications.view')) {
      this.getNotificationData();
    }
  }

  toggleNotificationMobile() {
    this.openNotification = !this.openNotification;
  }

  getNotificationData() {
    this.notification.getnotification().subscribe(
      apiData => {
        this.notificationData = apiData;
        this.notificationCount = this.notificationData?.length;
        this.firstFourNotifications = this.notificationData?.slice(0, 4);
      },
      error => {
        console.error("Error fetching notifications:", error);
      }
    );
  }
}