import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EventDataService } from './event-data.service';

// Review 08 Dec 2026: the legacy services pasted values into the address as they were, so a date carrying an offset
// ("+05:30") reached the API with the plus turned into a space.
describe('EventDataService (legacy addresses)', () => {
  it('encodes the values it puts into the address', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(EventDataService).getonTime('2026-12-08T10:00:00+05:30', '1,2').subscribe();

    const request = http.expectOne(r => r.url.includes('/EventTimes/available'));
    expect(request.request.url).toContain('date=2026-12-08T10%3A00%3A00%2B05%3A30');
    expect(request.request.url).toContain('venueIds=1%2C2');
    request.flush([]);
    http.verify();
  });
});
