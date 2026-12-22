import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { CalenderService } from 'src/app/shared/services/calender.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { CalenderdatesComponent } from './calenderdates.component';

// The calendar shows every booking, so sellers see what is free. A seller who sees only their own bookings was given the edit dialog
// for anyone's, and the save answered "Event not found" (22 Dec 2026). Someone else's booking now opens read-only.
describe('CalenderdatesComponent opening a booking', () => {
  let component: CalenderdatesComponent;
  let bookings: jasmine.SpyObj<BookingHistoryService>;
  let modal: jasmine.SpyObj<ModalService>;
  const adminsBooking = { eventsId: 1, guestName: 'Priya Shah', ownerUserId: 1, ownerName: 'admin' };
  const sellersBooking = { eventsId: 5, guestName: 'Ravi', ownerUserId: 7, ownerName: 'Dhrumi Patel' };

  /** Signs in as user 7 with these permissions, as GET /api/me answers. */
  const signIn = async (permissions: { key: string; scope: string }[]) => {
    const perm = TestBed.inject(PermissionService);
    const loading = perm.load();
    TestBed.inject(HttpTestingController).expectOne(`${environment.backendAPIURL}/me`).flush({ userId: 7, roleName: 'Test', permissions });
    await loading;
    component = TestBed.createComponent(CalenderdatesComponent).componentInstance;   // ngOnInit is not run: nothing is loaded
  };
  const seller = [{ key: 'events.view', scope: 'own' }, { key: 'events.edit.request', scope: 'all' }];

  beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 7 } }));
    bookings = jasmine.createSpyObj<BookingHistoryService>('BookingHistoryService', ['booking']);
    bookings.booking.and.returnValue(of({ eventsId: 5, guestName: 'Ravi, loaded' }));
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: BookingHistoryService, useValue: bookings },
        { provide: ModalService, useValue: modal },
        { provide: CalenderService, useValue: {} },
        { provide: ReportsService, useValue: {} },
        { provide: EventDataService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: LeadSourcesService, useValue: {} },
        { provide: LostReasonsService, useValue: {} }],
    });
    TestBed.overrideComponent(CalenderdatesComponent, { set: { template: '', styleUrls: [] } });
  });

  afterEach(() => ['user', 'permissions'].forEach(k => localStorage.removeItem(k)));

  it("opens a seller's own booking in the edit dialog", async () => {
    await signIn(seller);
    component.onviewdeails(sellersBooking, null);
    expect(component.editingAllowed).toBeTrue();
    expect(modal.open).toHaveBeenCalled();
  });

  it("opens someone else's booking read-only, from the calendar's own row, without asking the API for it", async () => {
    await signIn(seller);
    component.onviewdeails(adminsBooking, null);
    expect(component.editingAllowed).toBeFalse();
    expect(component.viewdails).toBe(adminsBooking);
    expect(bookings.booking).not.toHaveBeenCalled();   // the API would answer "not found"
  });

  it("lets someone who sees every booking change anyone's", async () => {
    await signIn([{ key: 'events.view', scope: 'all' }, { key: 'events.edit.direct', scope: 'all' }]);
    component.onviewdeails(adminsBooking, null);
    expect(component.editingAllowed).toBeTrue();
  });

  it('shows a booking read-only, loaded from the API, to someone who may see it but not change it', async () => {
    await signIn([{ key: 'events.view', scope: 'all' }]);
    component.onviewdeails(sellersBooking, null);
    expect(component.editingAllowed).toBeFalse();
    expect(bookings.booking).toHaveBeenCalledOnceWith(5);
    expect(component.viewdails.guestName).toBe('Ravi, loaded');
  });
});
