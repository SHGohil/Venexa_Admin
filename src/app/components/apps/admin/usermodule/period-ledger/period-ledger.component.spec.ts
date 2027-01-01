import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of } from 'rxjs';
import { CreditNotesService } from 'src/app/shared/services/credit-notes.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PeriodLedgerComponent } from './period-ledger.component';

// Money received and Credit notes (bug list, 1 Jan 2027).
describe('PeriodLedgerComponent', () => {
  let asked: jasmine.Spy;
  let navigate: jasmine.Spy;
  const answer = (items: unknown[], total = items.length) => of({ items, total, received: 500, refunded: 0, depositsHeld: 0, credited: 500 });
  const address = () => navigate.calls.mostRecent().args[1].queryParams;

  function open(params: Record<string, string> = {}, mode = 'payments'): PeriodLedgerComponent {
    asked = jasmine.createSpy('period').and.returnValue(answer([{}]));
    navigate = jasmine.createSpy('navigate');
    TestBed.configureTestingModule({
      providers: [
        { provide: PaymentsService, useValue: { period: asked } },
        { provide: CreditNotesService, useValue: { period: asked } },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { mode }, queryParamMap: convertToParamMap(params) } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideComponent(PeriodLedgerComponent, { set: { template: '', styleUrls: [] } });
    return TestBed.createComponent(PeriodLedgerComponent).componentInstance;
  }

  it('opens on the days, the choice and the page in the address, and keeps them there (MON-01)', () => {
    const page = open({ from: '2026-12-01', to: '2026-12-29', show: 'Refund', page: '2' });
    page.ngOnInit();
    expect(asked).toHaveBeenCalledOnceWith('2026-12-01', '2026-12-29', 'Refund', 2, page.pageSize);
    expect(navigate).not.toHaveBeenCalled();
    page.kind = 'Deposit';
    page.show();
    expect(address()).toEqual({ from: '2026-12-01', to: '2026-12-29', show: 'Deposit', page: null });
  });

  it('leaves the usual days and an unknown choice out of the address', () => {
    const page = open({ show: 'nonsense' });
    page.ngOnInit();
    expect(page.kind).toBe('');
    page.setPage(2);
    expect(address()).toEqual({ from: null, to: null, show: null, page: '2' });
  });

  it('shows the last page when the address names one the list no longer has', () => {
    const page = open({ page: '9' });
    asked.and.returnValues(answer([], 3), answer([{}, {}, {}]));
    page.ngOnInit();
    expect(page.page).toBe(1);
    expect(page.paid?.items.length).toBe(3);
  });

  for (const mode of ['payments', 'credits']) {
    it(`takes the old figures away when a day is missing, also an answer still on its way (MON-02, ${mode})`, () => {
      const page = open({}, mode);
      page.ngOnInit();
      expect(page.loaded).toBeTrue();
      const late = new Subject<unknown>();
      asked.and.returnValue(late);
      page.show();
      page.from = '';
      page.show();
      expect(page.error).toBe('Choose the first and last day.');
      expect(page.loaded).toBeFalse();
      late.next({ items: [{}], total: 1 });
      expect(page.loaded).toBeFalse();
      expect(page.loading).toBeFalse();
    });
  }
});
