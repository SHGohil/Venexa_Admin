import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { EditeventComponent } from './editevent.component';

/**
 * Review N-UI-1 (12 Dec 2026): an enquiry saved without a date could never be saved again from this dialog. Its first day was
 * locked, Save sent '' and the API refused it, and Move booking needs a date to move from.
 */
describe('EditeventComponent with an enquiry that has no date yet', () => {
  const saveUrl = `${environment.backendAPIURL}/Events/31`;
  let component: EditeventComponent;
  let backend: HttpTestingController;

  const enquiry = (eventDate: string | null, eventStatusId = 0) => ({
    eventsId: 31, rowVersion: 'AAAA', personName: 'Asha', guestName: 'Ravi', phonenumber: '9811111111', eventDate, eventEndDate: eventDate,
    eventType: { eventTypeId: 1 }, eventStatusId, venueIds: '6', eventTimeIdslist: [{ eventTimeId: 2 }], comment: 'Wants a stage',
  });

  const open = (event: any) => {
    const fixture = TestBed.createComponent(EditeventComponent);
    component = fixture.componentInstance;
    component.event = event;
    component.ngOnInit();
    return fixture;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [EditeventComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => false } }],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  it('lets the first day be chosen, and saves an Open enquiry still without one as null', () => {
    open(enquiry(null));
    expect(component.undated).toBeTrue();
    expect(component.form.controls.eventDate.enabled).toBeTrue();

    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ eventDate: null, eventEndDate: null, comment: 'Wants a stage' }));
  });

  it('marks the last day itself when it is before the first, whichever of the two was changed', () => {
    open(enquiry('2027-02-14'));
    const { eventDate, eventEndDate } = component.form.controls;
    eventDate.setValue('2027-02-16');
    expect(eventEndDate.errors).toEqual({ before: true });
    component.save();
    expect(eventEndDate.touched).withContext('so Save can go to it').toBeTrue();
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);

    eventEndDate.setValue('2027-02-16');
    expect(eventEndDate.valid).toBeTrue();
  });

  it('sends the day chosen, and asks for one before making the enquiry Tentative', () => {
    open(enquiry(null));
    component.form.controls.eventStatusId.setValue('1');
    component.save();
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);
    expect(component.form.controls.eventDate.hasError('required')).toBeTrue();

    component.form.controls.eventDate.setValue('2027-02-14');
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ eventDate: '2027-02-14', eventEndDate: '2027-02-14', eventStatusId: 1 }));
  });

  // The reason is at the end of a form longer than the screen, while Save is always in view: a refused save looked as if nothing happened.
  it('brings the reason into view when the API refuses the save', fakeAsync(() => {
    open(enquiry('2027-03-01T00:00:00'));
    const scrolled = spyOn(Element.prototype, 'scrollIntoView');

    component.save();
    expect(scrolled).not.toHaveBeenCalled();
    backend.expectOne(r => r.method === 'POST' && r.url === saveUrl).flush('The hall is taken.', { status: 400, statusText: 'Bad Request' });
    tick();
    expect(scrolled).toHaveBeenCalledTimes(1);
    const shown = scrolled.calls.mostRecent().object as HTMLElement;
    expect(shown.className).toContain('ee-error');
    expect(shown.textContent).toBe('The hall is taken.');
  }));

  // Six digits looked fine here until the API refused them on save (it needs seven, as New Enquiry does).
  it('asks for a phone number of at least 7 digits before anything is sent', fakeAsync(() => {
    const rule = 'Enter a phone number of 7 to 15 digits.';
    const fixture = open(enquiry('2027-03-01T00:00:00'));
    const shown = () => { tick(); return [...fixture.nativeElement.querySelectorAll('.ui-err')].map((e: HTMLElement) => e.textContent); };
    expect(shown()).not.toContain(rule);   // drawn once first: that fills the form

    component.form.controls.phonenumber.setValue('981112');
    component.save();
    expect(shown()).toContain(rule);
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);

    component.form.controls.phonenumber.setValue('9811122');
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ phonenumber: '9811122' }));
  }));

  // ENQ-06 (31 Dec 2026): 150.7 guests was saved as 150 here too.
  it('refuses a guest count with decimals before anything is sent', fakeAsync(() => {
    const rule = 'Enter a whole number of guests, 1 or more, or leave it blank.';
    const fixture = open(enquiry('2027-03-01T00:00:00'));
    const shown = () => { tick(); return [...fixture.nativeElement.querySelectorAll('.ui-err')].map((e: HTMLElement) => e.textContent); };
    expect(shown()).not.toContain(rule);

    component.form.controls.guestCount.setValue('150.7');
    component.save();
    expect(shown()).toContain(rule);
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);

    component.form.controls.guestCount.setValue('150');
    component.save();
    expect(backend.expectOne(r => r.method === 'POST' && r.url === saveUrl).request.body).toEqual(jasmine.objectContaining({ guestCount: 150 }));
  }));

  // ENQ-08 (31 Dec 2026): only spaces counted as a name until the API refused them.
  it('takes a name of only spaces for an empty one', fakeAsync(() => {
    const fixture = open(enquiry('2027-03-01T00:00:00'));
    const shown = () => { tick(); return [...fixture.nativeElement.querySelectorAll('.ui-err')].map((e: HTMLElement) => e.textContent); };
    expect(shown()).toEqual([]);

    component.form.patchValue({ guestName: '   ', personName: '  ' });
    component.save();
    expect(shown()).toEqual(['Attending sales executive is required.', 'Guest name is required.']);
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);
  }));

  // Review N-UI-4 (13 Dec 2026): extending the hold changed the booking, and the form's next save was refused as someone else's change.
  it('saves with the version the booking has after its hold was extended', () => {
    open(enquiry('2027-03-01T00:00:00', 1));
    component.onHoldExtended({ holdExpiresAt: '2027-02-20T00:00:00Z', rowVersion: 'BBBB' });

    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ rowVersion: 'BBBB' }));
  });

  it('keeps the first day locked on a booking that already has one', () => {
    open(enquiry('2027-03-01T00:00:00'));
    expect(component.undated).toBeFalse();
    expect(component.form.controls.eventDate.disabled).toBeTrue();
  });
});

/**
 * GAP-01 (22 Dec 2026, owner's decision D1): a confirmed booking was read-only here, so a wrong phone number or a new guest count
 * could not be corrected anywhere. Its details can now be edited (saved directly or sent for approval by the API's edit rule); its
 * dates, status, halls and slots stay locked, because Move and Cancel booking change those with everything that hangs off them.
 */
describe('EditeventComponent with a confirmed booking', () => {
  const saveUrl = `${environment.backendAPIURL}/Events/32`;
  const ruleUrl = `${environment.backendAPIURL}/Events/32/edit-rule`;
  let component: EditeventComponent;
  let backend: HttpTestingController;

  const booking = (eventStatusId: number) => ({
    eventsId: 32, rowVersion: 'AAAA', personName: 'Asha', guestName: 'Ravi', phonenumber: '9811111111',
    eventDate: '2027-03-10T00:00:00', eventEndDate: '2027-03-11T00:00:00', eventType: { eventTypeId: 1 }, eventStatusId,
    venueIds: '6', eventTimeIdslist: [{ eventTimeId: 2 }], eventFoodTypeId: 1, guestCount: 120, comment: 'Stage at the north end',
  });

  const open = (event: any) => {
    component = TestBed.createComponent(EditeventComponent).componentInstance;
    component.event = event;
    component.ngOnInit();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [EditeventComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: (key: string) => key === 'events.edit.direct' } }],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  it('opens for editing with only the dates, status, halls and slots locked, and saves a new guest count with those unchanged', () => {
    open(booking(2));
    expect(component.readOnly).toBeFalse();
    const c = component.form.controls;
    expect([c.eventDate, c.eventEndDate, c.eventStatusId, c.venueIds, c.eventTimeIds].every(control => control.disabled)).toBeTrue();
    expect([c.guestName, c.phonenumber, c.guestCount, c.eventFoodtypeId, c.comment].every(control => control.enabled)).toBeTrue();
    expect(component.confirmedNote).toContain('dates, halls, slots and status are locked');
    expect(component.moveHelp).toBe('To change its dates, halls or slots, move the booking:');

    c.guestCount.setValue('300');
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({
      guestCount: 300, eventDate: '2027-03-10', eventEndDate: '2027-03-11', eventStatusId: 2, venueIds: '6', eventTimeIds: '2', rowVersion: 'AAAA',
    }));
  });

  // CHG-01: an approval leaves the executive out, so it cannot be asked for.
  it('locks the executive for someone whose edits wait for approval, and leaves it open for a direct edit', () => {
    const rule = { canEdit: true, needsApproval: true, hasPendingRequest: false, pendingRequestBy: null, pendingSince: null, message: 'Waits for approval.' };
    open(booking(0));
    const executive = component.form.controls.personName;
    executive.setValue('Karan');   // typed before the rule arrived
    backend.expectOne(ruleUrl).flush(rule);
    expect(executive.disabled).toBeTrue();
    expect(component.form.controls.guestName.enabled).toBeTrue();
    component.save();
    expect(backend.expectOne(r => r.method === 'POST' && r.url === saveUrl).request.body.personName).toBe('Asha');

    open(booking(0));
    backend.expectOne(ruleUrl).flush({ ...rule, needsApproval: false });
    expect(component.form.controls.personName.enabled).toBeTrue();
  });

  // GAP-14: emptying a wrong budget said "Saved" and the old one came back, as a blank alone means "unchanged" to the API.
  it('names the details that were emptied, and only those, for the API to remove', () => {
    open({ ...booking(2), budget: 90000 });   // no lead source on it
    const c = component.form.controls;
    c.budget.setValue('');
    c.guestCount.setValue(null);   // what a number box gives when it is emptied
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ budget: null, guestCount: null, leadSourceId: null, clear: ['guestCount', 'budget'] }));
  });

  it('removes nothing when no detail was emptied', () => {
    open({ ...booking(2), budget: 0, leadSourceId: 3 });
    component.form.controls.guestCount.setValue('90');
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ budget: 0, guestCount: 90, leadSourceId: 3, clear: [] }));
  });

  // The calendar offered to change someone else's booking to a seller who sees only their own, and the save failed with "Event not found".
  it('locks every field and says why when the API will not show this person the booking', () => {
    open(booking(2));
    backend.expectOne(r => r.method === 'GET' && r.url === ruleUrl).flush('Event not found', { status: 404, statusText: 'Not Found' });
    expect(component.readOnly).toBeTrue();
    expect(component.form.disabled).toBeTrue();
    expect(component.rule?.message).toBe('You cannot change this booking: it belongs to someone else, or it no longer exists.');
    component.save();
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);
  });

  it('stays open for editing when the edit rule could not be read for another reason', () => {
    open(booking(1));
    backend.expectOne(r => r.method === 'GET' && r.url === ruleUrl).flush('Server error', { status: 500, statusText: 'Server Error' });
    expect(component.readOnly).toBeFalse();
  });

  it('locks every field, and saves nothing, when the edit rule says this person cannot change the booking', () => {
    open(booking(2));
    backend.expectOne(r => r.method === 'GET' && r.url === ruleUrl).flush({
      canEdit: false, needsApproval: true, hasPendingRequest: true, pendingRequestBy: 'you', pendingSince: null,
      message: 'A move asked for by you is waiting for approval. Other changes can be asked for once it has been decided.',
    });
    expect(component.readOnly).toBeTrue();
    expect(component.form.disabled).toBeTrue();
    component.save();
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);
  });

  it('leaves the halls, slots, status and last day of a booking that is not confirmed open to change', () => {
    open(booking(1));
    const c = component.form.controls;
    expect([c.eventEndDate, c.eventStatusId, c.venueIds, c.eventTimeIds].every(control => control.enabled)).toBeTrue();
    expect(component.moveHelp).toBe('The first day is not changed in this form. To change it, move the booking:');
  });
});
