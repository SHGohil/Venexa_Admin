import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashEvent } from '../dashboard.models';
import { DashEnquiriesComponent } from './dash-enquiries.component';

/** DASH-06: an enquiry saved without a date had an empty "Event date" cell, as if something had failed to load. */
describe('DashEnquiriesComponent', () => {
  const eventDate = (date: Date | null): string => {
    const e: DashEvent = {
      id: 1, date, endDate: null, title: 'Wedding', customer: 'Asha', venue: '', slot: '',
      statusId: 0, owner: '', created: null, holdExpires: null, raw: {},
    };
    TestBed.configureTestingModule({ imports: [DashEnquiriesComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DashEnquiriesComponent);
    fixture.componentRef.setInput('bookings', { state: 'ready', data: { enquiries: [e] } });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('[data-label="Event date"]')?.textContent?.trim() ?? '';
  };

  it('says "No date" for an enquiry without one', () => { expect(eventDate(null)).toBe('No date'); });
  it('shows the date of one that has it', () => { expect(eventDate(new Date(2027, 1, 14))).toBe('14 Feb 2027'); });
});
