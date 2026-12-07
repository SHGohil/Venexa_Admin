import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import { NgSelectModule } from '@ng-select/ng-select';
import { SharedModule } from 'src/app/shared/shared.module';
import { EditeventComponent } from './editevent/editevent.component';
import { EventFollowupsComponent } from './event-followups/event-followups.component';
import { HoldInfoComponent } from './hold-info/hold-info.component';
import { MoveBookingComponent } from './move-booking/move-booking.component';
import { CancelBookingComponent } from './cancel-booking/cancel-booking.component';

/**
 * R-33: the booking pieces more than one area embeds: the one booking edit dialog (with its hold, follow-ups and move parts)
 * and Cancel booking. The area modules (bookings, finance, ...) and the dashboard import it; nothing here has a route.
 */
@NgModule({
  declarations: [EditeventComponent, EventFollowupsComponent, HoldInfoComponent, MoveBookingComponent, CancelBookingComponent],
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule],
  exports: [EditeventComponent, EventFollowupsComponent, HoldInfoComponent, MoveBookingComponent, CancelBookingComponent],
})
export class BookingCommonModule {}
