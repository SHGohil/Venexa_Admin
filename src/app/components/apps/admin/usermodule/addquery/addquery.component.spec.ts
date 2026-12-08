import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { BookingOwnerService } from 'src/app/shared/services/booking-owner.service';
import { CustomersService } from 'src/app/shared/services/customers.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { AddqueryComponent } from './addquery.component';

// Review 08 Dec 2026: New Enquiry read the saved login's `userdata.userId` without a check and failed to open when it was missing.
describe('AddqueryComponent (new enquiry)', () => {
  let saved: string | null;

  beforeEach(() => {
    saved = localStorage.getItem('user');
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: {} },
        { provide: EventDataService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: CustomersService, useValue: {} },
        { provide: FollowUpsService, useValue: {} },
        { provide: LeadSourcesService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: BookingOwnerService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(AddqueryComponent, { set: { template: '', styleUrls: [] } });
  });

  afterEach(() => {
    if (saved === null) { localStorage.removeItem('user'); } else { localStorage.setItem('user', saved); }
  });

  it('opens for a login saved without its user details', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't' }));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;   // ngOnInit is not run: nothing is loaded
    expect(component.loginid).toBeNull();
  });

  it('keeps the signed-in user as the one who created the enquiry', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    expect(TestBed.createComponent(AddqueryComponent).componentInstance.loginid).toBe(12);
  });
});
