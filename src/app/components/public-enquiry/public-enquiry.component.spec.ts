import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { PublicEnquiryComponent } from './public-enquiry.component';

/**
 * Review SEC-1 (10 Dec 2026): the page sent its own "opened at" time, which a script could forge. It now sends the API's signed token,
 * keeps it when an enquiry is refused for an ordinary reason (so a quick retry is not taken for a bot), and fetches a new one only
 * when the API says the page had been open too long, or after an enquiry is made.
 */
describe('PublicEnquiryComponent form token', () => {
  const api = environment.backendAPIURL;
  const age = PublicEnquiryComponent.TokenMinAgeMs;
  let component: PublicEnquiryComponent;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PublicEnquiryComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    component = TestBed.createComponent(PublicEnquiryComponent).componentInstance;
    backend = TestBed.inject(HttpTestingController);
    component.ngOnInit();
    backend.expectOne(`${api}/public/form`).flush({ token: 'first' });
    backend.match(() => true).forEach(r => r.flush(r.request.url.endsWith('/privacy') ? { text: '' } : { venues: [], slots: [], eventTypes: [] }));
    component.venue = { venueId: 1 } as any;
    component.date = '2027-01-15';
    component.slotIds = [2];
    component.form.patchValue({ name: 'Asha Rao', phone: '9811000001', consent: true });
  });

  afterEach(() => backend.verify());

  it('sends the token, keeps it after an ordinary refusal and fetches a new one when the page had been open too long', fakeAsync(() => {
    tick(age);
    component.send();
    let post = backend.expectOne(`${api}/public/enquiry`);
    expect(post.request.body.formToken).toBe('first');
    expect(post.request.body.startedAt).toBeUndefined();
    post.flush('Please choose when you would like to use the venue.', { status: 400, statusText: 'Bad Request' });
    backend.expectNone(`${api}/public/form`);

    component.send();
    post = backend.expectOne(`${api}/public/enquiry`);
    expect(post.request.body.formToken).toBe('first');
    post.flush('This page had been open too long.', { status: 410, statusText: 'Gone' });
    backend.expectOne(`${api}/public/form`).flush({ token: 'second' });

    tick(age);
    component.send();
    post = backend.expectOne(`${api}/public/enquiry`);
    expect(post.request.body.formToken).toBe('second');
    post.flush({ status: 'received', reference: 9 });
    backend.expectOne(`${api}/public/form`).flush({ token: 'third' });   // ready for another enquiry
    expect(component.done).toEqual({ reference: 9 });
    discardPeriodicTasks();
  }));

  // Review P-1 (12 Dec 2026): sent within 2.5 s of the token, the API answers "received" with no reference and saves nothing, and the
  // page said thank you.
  it('waits until the token is old enough, and does not say thank you for an answer with no reference', fakeAsync(() => {
    component.send();
    expect(component.sending).toBeTrue();
    backend.expectNone(`${api}/public/enquiry`);
    tick(age);
    const post = backend.expectOne(`${api}/public/enquiry`);
    post.flush({ status: 'received', reference: null });
    expect(component.done).toBeNull();
    expect(component.error).toContain('did not go through');
    backend.expectOne(`${api}/public/form`).flush({ token: 'second' });
    discardPeriodicTasks();
  }));

  // Review P-3 (13 Dec 2026): a failed load said "Enquiries are not open online right now" whatever the cause.
  it('says enquiries are closed only on a 404, and offers to try again after any other failure', () => {
    component.info = null as any;
    component.loadInfo();
    backend.expectOne(`${api}/public/info`).flush('busy', { status: 429, statusText: 'Too Many Requests' });
    expect(component.loadFailed).toBeTrue();
    expect(component.unavailable).toBeFalse();

    component.loadInfo();
    backend.expectOne(`${api}/public/info`).flush('off', { status: 404, statusText: 'Not Found' });
    expect(component.unavailable).toBeTrue();
    expect(component.loadFailed).toBeFalse();
  });

  // Review P-12 (12 Dec 2026): when the time was taken meanwhile the month reloaded, but the taken time stayed ticked, so sending
  // again was refused the same way.
  it('unticks a time taken meanwhile, back on the chosen day\'s month', fakeAsync(() => {
    component.slotIds = [2, 3];
    component.year = 2027; component.monthIndex = 4;   // looking at May after choosing 15 January
    tick(age);
    component.send();
    backend.expectOne(`${api}/public/enquiry`).flush('That time has just been taken.', { status: 409, statusText: 'Conflict' });
    const month = backend.expectOne(r => r.url === `${api}/public/availability`);
    expect(month.request.params.get('month')).toBe('2027-01');
    month.flush({ venueId: 1, month: '2027-01', days: [{ date: '2027-01-15T00:00:00', status: 'partly', busySlotIds: [2] }] });
    expect(component.slotIds).toEqual([3]);
    expect(component.isBusy({ eventTimeId: 2 } as any)).toBeTrue();
    expect(component.date).toBe('2027-01-15');
    discardPeriodicTasks();
  }));
});

/** The list holds what the venue calls event types: food choices, occasions or both. The label was always "Menu preference". */
describe('PublicEnquiryComponent event type label', () => {
  it('is the one the API sends', () => {
    TestBed.configureTestingModule({ imports: [PublicEnquiryComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(PublicEnquiryComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.info = { business: 'Venue', intro: null, venues: [{ venueId: 1, name: 'Hall', description: null }], slots: [], eventTypes: [{ eventTypeId: 1, name: 'Marriage Function' }], eventTypeLabel: 'Occasion', logoVersion: null } as any;
    component.loading = false;
    component.venue = component.info!.venues[0];
    component.date = '2027-01-15';
    component.slotIds = [2];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('label[for=peType]')?.textContent?.trim()).toBe('Occasion');
  });
});
