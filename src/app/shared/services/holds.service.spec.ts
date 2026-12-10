import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HoldsService } from './holds.service';

// Review CON-11 (10 Dec 2026): the hold warning never sent the booking's last day, so a booking over several days was checked
// against its first day only.
describe('HoldsService.others', () => {
  let holds: HoldsService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    holds = TestBed.inject(HoldsService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sends the last day of a booking over several days', () => {
    holds.others([1, 2], [3], '2027-05-01T00:00:00', 12, '2027-05-03T00:00:00').subscribe();
    const req = backend.expectOne(r => r.url.endsWith('/Events/holds'));
    expect(req.request.params.get('date')).toBe('2027-05-01');
    expect(req.request.params.get('endDate')).toBe('2027-05-03');
    expect(req.request.params.get('venueIds')).toBe('1,2');
    req.flush([]);
  });

  it('leaves the last day out for a one-day booking', () => {
    holds.others([1], [3], '2027-05-01', null).subscribe();
    const req = backend.expectOne(r => r.url.endsWith('/Events/holds'));
    expect(req.request.params.has('endDate')).toBeFalse();
    expect(req.request.params.get('excludeId')).toBe('0');
    req.flush([]);
  });
});
