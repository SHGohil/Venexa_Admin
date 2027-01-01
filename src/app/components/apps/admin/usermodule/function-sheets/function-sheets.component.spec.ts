import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { FunctionSheetsService } from 'src/app/shared/services/function-sheets.service';
import { FunctionSheetsComponent } from './function-sheets.component';

// The list's dates (bug list, 1 Jan 2027).
describe('FunctionSheetsComponent', () => {
  let list: jasmine.Spy;
  let navigate: jasmine.Spy;

  function open(address: Record<string, string> = {}): FunctionSheetsComponent {
    list = jasmine.createSpy('list').and.returnValue(of([{ eventsId: 1, state: 'Draft' }, { eventsId: 2, state: 'Not started' }]));
    navigate = jasmine.createSpy('navigate');
    TestBed.configureTestingModule({
      providers: [
        { provide: FunctionSheetsService, useValue: { list } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideComponent(FunctionSheetsComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(FunctionSheetsComponent).componentInstance;
    page.ngOnInit();
    return page;
  }

  it('opens on the dates and the group in the address, and keeps them there (FS-02)', () => {
    const page = open({ from: '2027-01-01', to: '2027-07-31', show: 'attention' });
    expect(list).toHaveBeenCalledOnceWith('2027-01-01', '2027-07-31');
    expect(page.shown.map(r => r.eventsId)).toEqual([2]);
    expect(navigate).not.toHaveBeenCalled();
    page.show = 'Draft';
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ from: '2027-01-01', to: '2027-07-31', show: 'Draft', page: null });
  });

  it('leaves the usual 60 days and an unknown group out of the address', () => {
    const page = open({ show: 'nonsense' });
    expect(page.show).toBe('all');
    page.show = 'attention';
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ from: null, to: null, show: 'attention', page: null });
  });

  it('says what is wrong with the dates and asks the server nothing (FS-07)', () => {
    const page = open();
    list.calls.reset();
    for (const [from, to, at, why] of [
      ['2027-03-01', '2027-01-01', 'to', 'To cannot be before From.'],
      ['2027-03-01', '', 'to', 'Choose the last day.'],
      ['', '2027-03-01', 'from', 'Choose the first day.'],
      ['2027-01-01', '2028-06-01', 'to', 'Choose dates up to a year apart.'],
    ]) {
      Object.assign(page, { from, to });
      page.changeDates();
      expect(page.wrong).toEqual({ at, why } as any);
      expect(page.rows).toEqual([]);
      expect(page.loading).toBeFalse();
    }
    expect(list).not.toHaveBeenCalled();
    page.usualDates();
    expect(page.wrong).toBeNull();
    expect(page.rows.length).toBe(2);
  });
});
