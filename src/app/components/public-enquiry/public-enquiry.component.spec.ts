import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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

  it('sends the token, keeps it after an ordinary refusal and fetches a new one when the page had been open too long', () => {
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

    component.send();
    post = backend.expectOne(`${api}/public/enquiry`);
    expect(post.request.body.formToken).toBe('second');
    post.flush({ status: 'received', reference: 9 });
    backend.expectOne(`${api}/public/form`).flush({ token: 'third' });   // ready for another enquiry
    expect(component.done).toEqual({ reference: 9 });
  });
});
