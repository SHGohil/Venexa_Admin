import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BookedSlot, EventDataService } from './event-data.service';

describe('EventDataService', () => {
  // ENQ-02 (1 Jan 2027): only the first day of an event was asked about, so a hall booked on the second was offered as free.
  it('asks what is booked on every day of the event', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    let booked: BookedSlot[] = [];

    TestBed.inject(EventDataService).bookedSlots('2027-01-20', '2027-01-21').subscribe(answer => booked = answer);

    http.expectOne(r => r.urlWithParams.endsWith('/EventTimes/booked?first=2027-01-20&last=2027-01-21'))
      .flush([{ venueId: 2, eventTimeId: 4, days: ['2027-01-21'] }]);
    expect(booked).toEqual([{ venueId: 2, eventTimeId: 4, days: ['2027-01-21'] }]);
    http.verify();
  });
});
