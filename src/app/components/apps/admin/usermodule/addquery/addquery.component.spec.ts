import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { Subject, of } from 'rxjs';
import Swal from 'sweetalert2';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BookingOwnerService } from 'src/app/shared/services/booking-owner.service';
import { CustomersService } from 'src/app/shared/services/customers.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { AddqueryComponent } from './addquery.component';

// Review 08 Dec 2026: New Enquiry read the saved login's `userdata.userId` without a check and failed to open when it was missing.
describe('AddqueryComponent (new enquiry)', () => {
  let saved: string | null;
  let billing: jasmine.SpyObj<BillingService>;

  beforeEach(() => {
    saved = localStorage.getItem('user');
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['createQuote']);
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
        { provide: BillingService, useValue: billing },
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

  // Review N-UI-9 (13 Dec 2026): leaving New Enquiry or pressing Cancel threw a half-typed enquiry away without a word.
  it('counts a typed enquiry as unsaved, and Cancel then asks before clearing it', async () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;
    component.form = new FormGroup({ guestName: new FormControl(''), phonenumber: new FormControl(''), comment: new FormControl('') });   // ngOnInit is not run
    expect(component.hasUnsavedChanges()).toBeFalse();

    component.form.controls.guestName.setValue('Ravi');
    expect(component.hasUnsavedChanges()).toBeTrue();

    const fire = spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: false } as any);   // Stay
    await component.onclickcancel();
    expect(fire).toHaveBeenCalled();
    expect(component.form.controls.guestName.value).toBe('Ravi');
  });

  // Review N-UI-7 (13 Dec 2026): the free-slot answer for an earlier date could arrive last and show its slots under the date chosen after.
  it('shows the slots for the date chosen last, whichever answer arrives first', () => {
    const answers: Record<string, Subject<any[]>> = { '2027-01-10': new Subject(), '2027-01-11': new Subject() };
    TestBed.overrideProvider(EventDataService, { useValue: {
      geteventtype: () => of([{ eventTimeId: 1, eventTimeName: 'Morning' }, { eventTimeId: 2, eventTimeName: 'Evening' }]),
      getonTime: (date: string) => answers[date].asObservable(),
    } });
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;
    component.form = new FormGroup({ eventDate: new FormControl(''), eventTimeIds: new FormControl([]) });   // ngOnInit is not run
    component.venueIdsString = '6';

    component.form.controls.eventDate.setValue('2027-01-10');
    component.loadSlots();
    component.form.controls.eventDate.setValue('2027-01-11');
    component.loadSlots();
    answers['2027-01-11'].next([{ eventTimeId: 2 }]); answers['2027-01-11'].complete();   // the 11th: only the evening is free
    answers['2027-01-10'].next([{ eventTimeId: 1 }, { eventTimeId: 2 }]); answers['2027-01-10'].complete();   // the 10th answers late

    expect(component.timedata.map((t: any) => t.eventTimeName)).toEqual(['Morning (booked)', 'Evening']);
  });
  // Review, UI improvement 2 (14 Dec 2026): saving only cleared the form; the new booking had to be looked up again.
  it('quotes the enquiry just saved and opens the draft, and Add another clears the offer', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    const router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.overrideProvider(Router, { useValue: router });
    TestBed.overrideProvider(ToastService, { useValue: jasmine.createSpyObj('ToastService', ['success']) });
    billing.createQuote.and.returnValue(of({ quoteId: 31, number: 'Q-31' } as any));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;

    component.lastSaved = { eventsId: 44, guestName: 'Asha Rao', listedUnder: 'Enquiries' };
    component.quoteSaved();
    expect(billing.createQuote).toHaveBeenCalledOnceWith({ eventsId: 44, lines: [] });
    expect(router.navigate).toHaveBeenCalledWith(['/quotes'], { queryParams: { open: 31 } });

    component.addAnother();
    expect(component.lastSaved).toBeNull();
  });

  it('says which booking number the enquiry got and where the Daily Report lists it', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;

    component.lastSaved = { eventsId: 4, guestName: 'Priya Shah ', listedUnder: 'Enquiries' };
    expect(component.savedText).toBe("Priya Shah's enquiry is booking no. 4. You'll find it under Daily Report › Enquiries.");
    component.lastSaved = { eventsId: 5, guestName: '', listedUnder: 'History' };
    expect(component.savedText).toBe("The enquiry is booking no. 5. You'll find it under Daily Report › History.");
  });

  it('leaves out where to find it for someone who cannot open the Daily Report', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    TestBed.overrideProvider(PermissionService, { useValue: { has: (key: string) => key !== 'reports.view' } });
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;

    component.lastSaved = { eventsId: 4, guestName: 'Priya Shah', listedUnder: 'Enquiries' };
    expect(component.savedText).toBe("Priya Shah's enquiry is booking no. 4.");
  });

  it('lists an enquiry under History only once its last day is before today', () => {
    const today = '2026-12-22';
    expect(AddqueryComponent.listedUnder(null, null, today)).toBe('Enquiries');
    expect(AddqueryComponent.listedUnder('2026-12-22', '2026-12-22', today)).toBe('Enquiries');
    expect(AddqueryComponent.listedUnder('2027-01-05', null, today)).toBe('Enquiries');
    expect(AddqueryComponent.listedUnder('2026-12-21', '2026-12-23', today)).toBe('Enquiries');
    expect(AddqueryComponent.listedUnder('2026-12-20', '2026-12-21', today)).toBe('History');
    expect(AddqueryComponent.listedUnder('2026-12-01', '', today)).toBe('History');
  });
});

// Review, UI improvement 8 (14 Dec 2026): "New enquiry for this customer" on a customer's record opens this form with them filled in.
describe('AddqueryComponent from a customer record', () => {
  it('fills the guest name and phone from the address', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ name: ' Asha Rao ', phone: '98110 00001' }) } } },
        { provide: EventDataService, useValue: {} }, { provide: ToastService, useValue: {} }, { provide: CustomersService, useValue: {} },
        { provide: FollowUpsService, useValue: {} }, { provide: LeadSourcesService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } }, { provide: BookingOwnerService, useValue: {} },
        { provide: BillingService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(AddqueryComponent, { set: { template: '', styleUrls: [] } });
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;
    component.form = new FormGroup({ eventDate: new FormControl(''), venueIds: new FormControl(''), phonenumber: new FormControl(''), guestName: new FormControl('') }) as any;
    (component as any).prefillFromCalendar();
    expect(component.form.value.phonenumber).toBe('9811000001');
    expect(component.form.value.guestName).toBe('Asha Rao');
    localStorage.removeItem('user');
  });
});
