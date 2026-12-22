import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { HoldRow, HoldsService } from 'src/app/shared/services/holds.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { HoldInfoComponent } from './hold-info.component';

// GAP-10: a hold was not told that its date had been taken. The box now shows the confirmed booking that took the slot first,
// and does not offer to extend a hold that can no longer be confirmed.
describe('HoldInfoComponent (slot taken)', () => {
  const later = new Date(Date.now() + 2 * 86_400_000).toISOString();
  const confirmed: HoldRow = { eventsId: 9, guestName: null, personName: 'admin', eventDate: '2027-01-10', holdExpiresAt: null, confirmed: true };
  const otherHold: HoldRow = { eventsId: 4, guestName: 'Asha Mehta', personName: 'Dhrumi', eventDate: '2027-01-10', holdExpiresAt: later };

  function render(rows: HoldRow[], savedStatus = 1) {
    const holds = jasmine.createSpyObj<HoldsService>('HoldsService', ['others', 'extend']);
    holds.others.and.returnValue(of(rows));
    TestBed.configureTestingModule({
      declarations: [HoldInfoComponent],
      providers: [
        { provide: HoldsService, useValue: holds },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(HoldInfoComponent);
    Object.assign(fixture.componentInstance, { status: 1, savedStatus, eventId: 3, holdExpiresAt: later, venueIds: [7], timeIds: [1], date: '2027-01-10' });
    fixture.componentInstance.ngOnChanges({ status: {} as never });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { component: fixture.componentInstance, element, text: element.textContent ?? '' };
  }

  it('names the confirmed booking that took the slot and offers no extension', () => {
    const { component, element, text } = render([confirmed, otherHold]);

    expect(component.taken.map(row => row.eventsId)).toEqual([9]);
    expect(component.others.map(row => row.eventsId)).toEqual([4]);
    expect(text).toContain('This date has been taken.');
    expect(text).toContain('booking no. 9, admin');
    expect(text).toContain('can no longer be confirmed or extended');
    expect(element.querySelector('.hi-taken')).not.toBeNull();
    expect(text).not.toContain('Extend hold');
  });

  it('a new hold on a booked slot is told to choose another', () => {
    const { text } = render([confirmed], 0);

    expect(text).toContain('This slot is already booked.');
    expect(text).toContain('Choose another date, hall or slot to hold.');
  });

  it('with only other holds, the hold can still be extended', () => {
    const { component, element, text } = render([otherHold]);

    expect(component.taken).toEqual([]);
    expect(element.querySelector('.hi-taken')).toBeNull();
    expect(text).toContain('Also on hold for this venue, slot and day');
    expect(text).toContain('Extend hold');
  });
});
