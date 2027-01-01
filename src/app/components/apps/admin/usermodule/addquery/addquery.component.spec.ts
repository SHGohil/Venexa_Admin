import { Component, Input, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { Observable, Subject, defer, of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BookingOwnerService } from 'src/app/shared/services/booking-owner.service';
import { CustomersService } from 'src/app/shared/services/customers.service';
import { BookedSlot, EventDataService } from 'src/app/shared/services/event-data.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { AddqueryComponent } from './addquery.component';
import { EmptyStateComponent } from 'src/app/shared/components/empty-state/empty-state.component';

@Component({ selector: 'app-svg-icon', template: '' })
class IconStub {
  @Input() icon = '';
}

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

  it('says which booking number the enquiry got and where the Daily report lists it', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12 } }));
    const component = TestBed.createComponent(AddqueryComponent).componentInstance;

    component.lastSaved = { eventsId: 4, guestName: 'Priya Shah ', listedUnder: 'Enquiries' };
    expect(component.savedText).toBe("Priya Shah's enquiry is booking no. 4. You'll find it under Daily report › Enquiries.");
    component.lastSaved = { eventsId: 5, guestName: '', listedUnder: 'History' };
    expect(component.savedText).toBe("The enquiry is booking no. 5. You'll find it under Daily report › History.");
  });

  it('leaves out where to find it for someone who cannot open the Daily report', () => {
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

// GAP-26 (23 Dec 2026): when the pick lists could not be loaded, the form showed them empty and said nothing once the error box was closed.
describe('AddqueryComponent, the page', () => {
  let down: Set<string>;      // the lists the server does not answer for
  let asked: string[];
  let booked: BookedSlot[];   // what the server says is booked, and the days it was asked about
  let days: string[];
  let saved: string | null;

  const list = (name: string, rows: any[]): Observable<any> => defer(() => {
    asked.push(name);
    return down.has(name) ? throwError(() => ({ status: 0 })) : of(rows);
  });

  beforeEach(() => {
    saved = localStorage.getItem('user');
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 12, userName: 'Asha' } }));
    down = new Set(['venues', 'slots', 'types', 'owners', 'sources', 'booked']);
    asked = [];
    booked = [];
    days = [];
    TestBed.configureTestingModule({
      declarations: [AddqueryComponent, EmptyStateComponent],
      imports: [FormsModule, ReactiveFormsModule, NgSelectModule, IconStub],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: EventDataService, useValue: {
          getvenue: () => list('venues', [{ venueId: 6, venueName: 'Lotus Hall' }, { venueId: 7, venueName: 'Garden' }]),
          geteventtype: () => list('slots', [{ eventTimeId: 1, eventTimeName: 'Morning' }, { eventTimeId: 2, eventTimeName: 'Evening' }]),
          gettype: () => list('types', [{ eventTypeId: 3, eventTypeName: 'Wedding' }]),
          bookedSlots: (first: string, last: string) => { days.push(`${first} to ${last}`); return list('booked', booked); },
        } },
        { provide: ToastService, useValue: {} }, { provide: CustomersService, useValue: { byPhone: () => of(null) } },
        { provide: FollowUpsService, useValue: {} }, { provide: BillingService, useValue: {} },
        { provide: LeadSourcesService, useValue: { list: () => list('sources', [{ leadSourceId: 1, name: 'Walk-in' }]) } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: BookingOwnerService, useValue: { owners: () => list('owners', [{ userId: 12, userName: 'Asha' }]) } },
      ],
    });
  });

  afterEach(() => {
    if (saved === null) { localStorage.removeItem('user'); } else { localStorage.setItem('user', saved); }
  });

  function open() {
    const fixture = TestBed.createComponent(AddqueryComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const panel = () => page.querySelector('.es-error');
    const again = () => { panel()!.querySelector('button')!.click(); fixture.detectChanges(); };
    const pickDate = (day: string) => {
      const date = page.querySelector<HTMLInputElement>('#eventDate')!;
      date.value = day;
      date.dispatchEvent(new Event('input'));
      date.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    return { fixture, component: fixture.componentInstance, page, panel, again, pickDate };
  }

  it('says which lists are missing, and keeps the form for the caller’s name and number', () => {
    const { page, panel } = open();
    expect(panel()?.textContent).toContain('could not be loaded');
    expect(panel()?.textContent).toContain('venues, times of event, types of event, owners and lead sources');
    expect(page.querySelector('#guestName')).not.toBeNull();
  });

  it('says nothing when every list has loaded', () => {
    down.clear();
    expect(open().panel()).toBeNull();
  });

  it('asks again only for the missing lists, and keeps what was typed', () => {
    down = new Set(['venues', 'types']);
    const { component, page, panel, again } = open();
    expect(panel()?.textContent).toContain('venues and types of event');
    component.form.controls.guestName.setValue('Ravi');

    asked = [];
    down = new Set(['types']);
    again();
    expect(asked.sort()).toEqual(['types', 'venues']);
    expect(panel()?.textContent).toContain('types of event');
    expect(panel()?.textContent).not.toContain('venues');

    down.clear();
    again();
    expect(panel()).toBeNull();
    expect(page.querySelector('#eventTypeId')!.textContent).toContain('Wedding');
    expect(component.form.controls.guestName.value).toBe('Ravi');
  });

  it('checks the free halls again for the date already chosen', () => {
    const { page, again, pickDate } = open();
    pickDate('2027-01-10');
    expect(page.querySelector('.aq-avail')!.textContent).toContain('Could not check which halls are free');

    down.clear();
    again();
    expect(page.querySelector('.aq-avail')!.textContent).toContain('Lotus Hall');
  });

  it('chooses every venue once they load, when "All venues" was already switched on', () => {
    const { fixture, component, page, again, pickDate } = open();
    pickDate('2027-01-10');
    page.querySelector<HTMLInputElement>('#totalVenue')!.click();
    fixture.detectChanges();

    down.clear();
    again();
    expect(component.venueIdsString).toBe('6,7');
  });

  // GAP-17 (23 Dec 2026): a wrong year was saved without a word, and the enquiry went straight to History.
  describe('with a date in the past', () => {
    const warning = (page: HTMLElement) => page.querySelector('.aq-past')?.textContent ?? '';

    beforeEach(() => down.clear());

    it('warns, naming the date, and does not stop the enquiry from being saved', () => {
      const { component, page, pickDate } = open();
      expect(warning(page)).toBe('');
      pickDate('2020-01-10');
      expect(warning(page)).toContain('10 Jan 2020');
      expect(component.stillNeeded.join()).not.toContain('date');

      pickDate('2099-01-10');
      expect(warning(page)).toBe('');
    });

    it('says nothing for today', () => {
      const { component, page, pickDate } = open();
      pickDate(component.todayIso);
      expect(warning(page)).toBe('');
    });

    it('waits while the year is still being typed', () => {
      const { fixture, page, pickDate } = open();
      const date = page.querySelector('#eventDate')!;
      date.dispatchEvent(new Event('focus'));
      pickDate('0202-01-10');                      // on the way to 2027
      expect(warning(page)).toBe('');
      pickDate('0026-01-10');                      // "26" typed for the year, then on to the next field
      date.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      expect(warning(page)).toContain('0026');
    });

    it('warns for a past day chosen on the Calendar', () => {
      TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap({ date: '2020-01-10' }) } } });
      expect(warning(open().page)).toContain('10 Jan 2020');
    });
  });

  // The New enquiry bugs of the list of 31 Dec 2026 (ENQ-03 to ENQ-09): what was typed is checked, and said beside the field, before saving.
  describe('what is typed', () => {
    let sent: any[];

    beforeEach(() => {
      down.clear();
      sent = [];
      (TestBed.inject(EventDataService) as any).postevents = (enquiry: any) => { sent.push(enquiry); return of({ eventsId: 5 }); };
    });

    /** The page with a correct enquiry typed in and "More details" open. */
    function filled() {
      const opened = open();
      const { fixture, page, pickDate } = opened;
      const draw = () => { fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); };
      const type = (field: string, value: string) => {
        const box = page.querySelector<HTMLInputElement>(`#${field}`)!;
        box.value = value;
        box.dispatchEvent(new Event('input'));
        box.dispatchEvent(new Event('blur'));
        draw();
      };
      const press = (name: string) => { [...page.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent)!.includes(name))!.click(); draw(); };
      const text = (selector: string) => (page.querySelector(selector)?.textContent ?? '').trim();
      const messageAt = (field: string) => (page.querySelector(`#${field}`)!.closest('.ui-field')!.querySelector('.ui-err')?.textContent ?? '').trim();
      type('phonenumber', '5550100007');
      type('guestName', 'Ravi');
      pickDate('2099-01-10');
      press('Morning at Lotus Hall');
      press('More details');
      expect(text('.aq-ready')).toBe('Ready to save.');
      return { ...opened, draw, type, press, text, messageAt };
    }

    it('refuses a follow-up date in the past beside the field, and takes today', () => {
      const { component, page, type, press, text, messageAt } = filled();
      type('followUpDate', '2020-12-20');
      expect(messageAt('followUpDate')).toBe('Choose today or a later day.');
      expect(text('.aq-need')).toContain('a follow-up date of today or later');

      press('More details');                          // shut again with the mistake inside
      press('Save enquiry');
      expect(sent).toEqual([]);
      expect(page.querySelector('#followUpDate')).withContext('opened so it can be fixed').not.toBeNull();

      type('followUpDate', component.todayIso);
      expect(messageAt('followUpDate')).toBe('');
      expect(text('.aq-ready')).toBe('Ready to save.');
    });

    it('says beside Save only what is still missing, and nothing once the form is cleared', () => {
      const { type, press, text, component, draw } = filled();
      type('phonenumber', '');
      type('guestName', '');
      expect(text('.aq-missing')).withContext('Save was not pressed yet').toBe('');
      press('Save enquiry');
      expect(text('.aq-missing')).toBe('Please add phone number, guest name.');

      type('phonenumber', '5550100007');
      expect(text('.aq-missing')).toBe('Please add guest name.');
      type('guestName', 'Ravi');
      expect(text('.aq-missing')).toBe('');

      type('guestName', '');
      press('Save enquiry');
      (component as any).resetForm();                 // Cancel, "Leave without saving"
      draw();
      expect(text('.aq-missing')).toBe('');
    });

    it('recognises the same customer again after a save, and never on the empty form', fakeAsync(() => {
      const looked: string[] = [];
      (TestBed.inject(CustomersService) as any).byPhone = (phone: string) => { looked.push(phone); return of({ name: 'Ananya', eventCount: 1 }); };
      const { component, type, press } = filled();
      expect(component.knownCustomer).withContext('waits until the typing stops').toBeNull();
      tick(400);
      expect(component.knownCustomer?.name).toBe('Ananya');

      press('Save enquiry');
      expect(sent.length).toBe(1);
      expect(component.knownCustomer).toBeNull();
      type('phonenumber', '5550100007');
      tick(400);
      expect(component.knownCustomer?.name).toBe('Ananya');
      expect(looked).toEqual(['5550100007', '5550100007']);

      type('phonenumber', '5550100008');              // cleared before the look-up is sent
      (component as any).resetForm();
      tick(1000);
      expect(component.knownCustomer).toBeNull();
      expect(looked.length).toBe(2);
    }));

    it('takes whole numbers of guests only', () => {
      const { type, press, text, messageAt } = filled();
      for (const wrong of ['150.7', '0', '0.5']) {
        type('guestCount', wrong);
        expect(messageAt('guestCount')).withContext(wrong).toBe('Enter a whole number of guests, 1 or more.');
        expect(text('.aq-need')).withContext(wrong).toContain('a whole guest count of at least 1');
      }
      press('Save enquiry');
      expect(sent).toEqual([]);

      type('guestCount', '150');
      expect(messageAt('guestCount')).toBe('');
      press('Save enquiry');
      expect(sent[0].guestCount).toBe(150);
    });

    it('switches "All venues" off when a hall is taken off, and on when all are chosen again', () => {
      const { component, page, press, draw } = filled();
      expect(component.isAllVenueSelected).toBeFalse();
      page.querySelector<HTMLInputElement>('#totalVenue')!.click();
      draw();
      expect(component.venueIdsString).toBe('6,7');
      expect(component.isAllVenueSelected).toBeTrue();

      page.querySelector<HTMLElement>('#venueIds .ng-value-icon')!.click();
      draw();
      expect(component.venueIdsString).toBe('7');
      expect(component.isAllVenueSelected).toBeFalse();
      press('Morning at Lotus Hall');
      expect(component.venueIdsString).toBe('7,6');
      expect(component.isAllVenueSelected).toBeTrue();
    });

    it('takes a name of only spaces for an empty one', () => {
      const { type, press, text, messageAt } = filled();
      type('guestName', '   ');
      expect(messageAt('guestName')).toBe('Guest name is required.');
      type('personName', '  ');
      expect(messageAt('personName')).toBe('Attending sales executive is required.');
      expect(text('.aq-need')).toBe('Still needed: guest name, attending sales executive.');
      press('Save enquiry');
      expect(sent).toEqual([]);
    });

    it('counts the comment and stops it at 4,000 characters', () => {
      const { page, type } = filled();
      const comment = page.querySelector<HTMLTextAreaElement>('#comment')!;
      const count = () => comment.closest('.ui-field')!.querySelector('.ui-help')!.textContent;
      expect(comment.maxLength).toBe(4000);
      expect(count()).toBe('0 / 4,000 characters');
      type('comment', 'x'.repeat(1250));
      expect(count()).toBe('1,250 / 4,000 characters');
      type('comment', 'x'.repeat(4000));
      expect(count()).toBe('4,000 / 4,000 characters. The comment is full: anything after this is left out.');
      expect(['guestName', 'personName'].map(id => page.querySelector<HTMLInputElement>(`#${id}`)!.maxLength)).toEqual([200, 200]);
    });

    // Opened with "New enquiry for this customer": the number was filled in before anything listened for it.
    it('recognises the customer whose record it was opened from', fakeAsync(() => {
      (TestBed.inject(ActivatedRoute) as any).snapshot = { queryParamMap: convertToParamMap({ name: 'Ananya', phone: '5550100007' }) };
      (TestBed.inject(CustomersService) as any).byPhone = (phone: string) => of({ name: 'Ananya', phone, eventCount: 2 });
      const { component } = open();
      tick(400);
      expect(component.knownCustomer?.eventCount).toBe(2);
    }));
  });

  // ENQ-02 (1 Jan 2027): only the first day was checked, so a hall booked on the second day was offered, and saved, as free.
  describe('which halls are free', () => {
    beforeEach(() => down.clear());

    const pickLastDay = (page: HTMLElement, fixture: { detectChanges(): void }, day: string) => {
      const box = page.querySelector<HTMLInputElement>('#eventEndDate')!;
      box.value = day;
      box.dispatchEvent(new Event('input'));
      box.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const chip = (page: HTMLElement, name: string) => [...page.querySelectorAll<HTMLButtonElement>('.aq-slot')].find(b => b.getAttribute('aria-label')!.startsWith(name))!;

    it('checks every day of the event, and names the day a slot is booked', () => {
      const { fixture, component, page, pickDate } = open();
      booked = [{ venueId: 6, eventTimeId: 2, days: ['2027-01-21'] }];
      pickDate('2027-01-20');
      pickLastDay(page, fixture, '2027-01-21');
      expect(days).toEqual(['2027-01-20 to 2027-01-20', '2027-01-20 to 2027-01-21']);
      expect(page.querySelector('.aq-avail-date')!.textContent).toContain('20 Jan 2027 to 21 Jan 2027');

      expect(chip(page, 'Evening at Lotus Hall').getAttribute('aria-label')).toBe('Evening at Lotus Hall, booked on 21 Jan');
      expect(chip(page, 'Evening at Lotus Hall').disabled).toBeTrue();
      expect(page.querySelector('.aq-avail-row')!.textContent).toContain('Evening is booked on 21 Jan.');
      expect(chip(page, 'Evening at Garden').disabled).toBeFalse();

      chip(page, 'Morning at Lotus Hall').click();
      fixture.detectChanges();
      expect(component.timedata.map((t: any) => t.eventTimeName)).toEqual(['Morning', 'Evening (booked)']);
      expect(component.slotsNote).toContain('any of these days');

      booked = [];
      pickLastDay(page, fixture, '');
      expect(days[2]).toBe('2027-01-20 to 2027-01-20');
      expect(chip(page, 'Evening at Lotus Hall').getAttribute('aria-label')).toBe('Evening at Lotus Hall, free');
      expect(component.slotsNote).toContain('on that date');
    });

    it('asks nothing while a year is being typed, and only about the first day when the last is before it', () => {
      const { fixture, component, page, pickDate } = open();
      pickDate('0202-01-20');
      expect(days).toEqual([]);
      expect(component.availState).toBe('idle');
      pickDate('2027-01-20');
      pickLastDay(page, fixture, '2027-01-19');
      expect(days).toEqual(['2027-01-20 to 2027-01-20', '2027-01-20 to 2027-01-20']);
    });

    it('names several days, and counts the rest', () => {
      const { component } = open();
      expect(component.dayList(['2027-01-20', '2027-01-21'])).toBe('20 Jan, 21 Jan');
      expect(component.dayList(['2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23'])).toBe('20 Jan, 21 Jan, 22 Jan and 1 more day');
    });

    it('gives the reason of the API when it will not check that many days', () => {
      const { fixture, component, page, pickDate } = open();
      pickDate('2027-01-20');
      (TestBed.inject(EventDataService) as any).bookedSlots = () => throwError(() => ({ status: 400, error: 'A booking can run for 30 days at most. Check the end date.' }));
      pickLastDay(page, fixture, '2027-05-20');
      expect(component.availState).toBe('error');
      expect(page.querySelector('.aq-avail')!.textContent).toContain('A booking can run for 30 days at most.');
      expect(page.querySelectorAll('.aq-slot').length).withContext('nothing is shown as free').toBe(0);
    });

    it('says under the slots that it could not check when the list of times fails after the answer', () => {
      const times = new Subject<any[]>();
      (TestBed.inject(EventDataService) as any).geteventtype = () => times;
      const { component, pickDate } = open();
      component.onSelect([{ venueId: 6 }]);
      pickDate('2027-01-20');
      expect(component.availState).toBe('loading');
      times.error({ status: 500 });
      expect(component.availState).toBe('error');
      expect(component.slotsNote).toContain('Could not check which slots are free');
    });

    // Review N-UI-7 (13 Dec 2026): the answer for an earlier date could arrive last and show its slots under the date chosen after.
    it('shows the slots for the date chosen last, whichever answer arrives first', () => {
      const answers: Record<string, Subject<BookedSlot[]>> = { '2027-01-10': new Subject(), '2027-01-11': new Subject() };
      (TestBed.inject(EventDataService) as any).bookedSlots = (first: string) => answers[first];
      const { component, pickDate } = open();
      component.onSelect([{ venueId: 6 }]);
      pickDate('2027-01-10');
      pickDate('2027-01-11');
      expect(component.availState).toBe('loading');
      answers['2027-01-11'].next([{ venueId: 6, eventTimeId: 1, days: ['2027-01-11'] }]);   // the 11th: only the evening is free
      answers['2027-01-10'].next([]);                                                        // the 10th answers late
      expect(component.timedata.map((t: any) => t.eventTimeName)).toEqual(['Morning (booked)', 'Evening']);
    });
  });


  // ENQ-01 (1 Jan 2027): a time that was booked at a second hall was dropped without a word, and the enquiry was saved without it.
  describe('one list of times for every hall', () => {
    const DINNER = 2, LUNCH = 1, LOTUS = 6, GARDEN = 7;
    beforeEach(() => down.clear());

    const note = (page: HTMLElement) => page.querySelector('.aq-tell[role="alert"]')?.textContent?.trim() ?? '';
    const at = (day: string, venueId = LOTUS, eventTimeId = DINNER): BookedSlot => ({ venueId, eventTimeId, days: [day] });
    function onDay(day = '2027-01-21') {
      const opened = open();
      opened.pickDate(day);
      return { ...opened, redraw: () => opened.fixture.detectChanges() };
    }

    it('says that the times apply to every hall, and what to do for different ones', () => {
      const { component, page, redraw } = onDay();
      const text = page.querySelector('#aq-same-times')!.textContent;
      expect(text).toContain('The chosen times apply to every selected hall.');
      expect(text).toContain('For different times in different halls, save a separate enquiry for each hall.');
      component.pickSlot(GARDEN, DINNER); redraw();
      expect(page.querySelector('.aq-sum')!.textContent).not.toContain('at every hall above');
      component.pickSlot(LOTUS, LUNCH); redraw();
      expect(page.querySelector('.aq-sum')!.textContent).toContain('at every hall above');
    });

    it('names the time it removed, the hall and the reason, and takes it back when that hall is taken off', () => {
      booked = [at('2027-01-21')];
      const { component, page, redraw } = onDay();
      component.pickSlot(GARDEN, DINNER); redraw();
      expect(note(page)).toBe('');

      component.pickSlot(LOTUS, LUNCH); redraw();
      expect(note(page)).toBe('Evening removed: Lotus Hall is already booked on this date. Change the hall or the time, or save without it.');
      expect(page.querySelector('.aq-removed')!.textContent).withContext('also beside Save').toContain('Evening removed: Lotus Hall');
      expect(component.timeIdesString).toBe('1');
      expect(component.form.controls.eventTimeIds.value).toEqual([LUNCH]);

      component.onSelect([{ venueId: GARDEN }]); redraw();
      expect(note(page)).toBe('');
      expect(component.timeIdesString).toBe('2,1');
    });

    it('does not bring a removed time back once the times were chosen again', () => {
      booked = [at('2027-01-21')];
      const { component, page, redraw } = onDay();
      component.pickSlot(GARDEN, DINNER);
      component.pickSlot(LOTUS, LUNCH);
      component.onSelectTime([{ eventTimeId: LUNCH }]); redraw();
      expect(note(page)).withContext('read, and a choice made').toBe('');
      component.onSelect([{ venueId: GARDEN }]);
      expect(component.timeIdesString).toBe('1');
    });

    it('says it too when another day or "All venues" takes the time away, and names every hall', () => {
      const { component, page, pickDate, redraw } = onDay('2027-01-20');
      component.pickSlot(GARDEN, DINNER);
      booked = [at('2027-01-21'), at('2027-01-21', GARDEN)];
      pickDate('2027-01-21');
      expect(note(page)).toContain('Evening removed: Garden is already booked on this date.');
      component.getValue(true); redraw();
      expect(note(page)).toContain('Evening removed: Garden and Lotus Hall are already booked on this date.');
    });

    it('names the day for an event of several days', () => {
      const { component, page, redraw } = onDay('2027-01-20');
      component.pickSlot(LOTUS, DINNER);
      component.pickSlot(GARDEN, LUNCH);
      component.form.controls.eventEndDate.setValue('2027-01-22');
      booked = [at('2027-01-21'), { venueId: GARDEN, eventTimeId: DINNER, days: ['2027-01-20', '2027-01-22'] }, at('2027-01-22', GARDEN, LUNCH)];
      component.onLastDayChange(); redraw();
      expect(note(page)).toBe('Evening removed: Lotus Hall is already booked on 21 Jan; Garden on 20 Jan, 22 Jan. '
        + 'Morning removed: Garden is already booked on 22 Jan. Change the hall or the time, or save without them.');
      expect(component.timeIdesString).toBe('');
    });

    it('waits with a save until the new day is checked, and does not save when a time was removed', () => {
      const { component, page, pickDate } = onDay('2027-01-20');
      const service = TestBed.inject(EventDataService) as any;
      const sent: any[] = [];
      service.postevents = (body: any) => { sent.push(body); return new Subject(); };
      component.form.patchValue({ guestName: 'Ravi', phonenumber: '9876543210' });
      component.pickSlot(LOTUS, DINNER);
      const save = () => [...page.querySelectorAll<HTMLButtonElement>('.aq-actions button')].pop()!;

      let answer = new Subject<BookedSlot[]>();
      service.bookedSlots = () => answer;
      pickDate('2027-01-21');
      save().click();
      expect(sent.length).toBe(0);
      answer.next([at('2027-01-21')]);
      expect(sent.length).withContext('the message is read first').toBe(0);
      expect(component.removedNote).toContain('Evening removed: Lotus Hall');

      answer = new Subject<BookedSlot[]>();
      pickDate('2027-01-22');
      save().click();
      expect(sent.length).toBe(0);
      answer.next([]);
      expect(sent.map(b => b.eventTimeIds)).withContext('free: it goes on by itself').toEqual(['2']);
    });
  });
});
