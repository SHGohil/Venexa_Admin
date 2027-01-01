import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { CancellationsService } from 'src/app/shared/services/cancellations.service';
import { CancellationsComponent } from './cancellations.component';

describe('CancellationsComponent', () => {
  it('opens on the days and the page in the address, and keeps them there (MON-01)', () => {
    const report = jasmine.createSpy('report').and.returnValue(of({ rows: [] }));
    const navigate = jasmine.createSpy('navigate');
    TestBed.configureTestingModule({
      providers: [
        { provide: CancellationsService, useValue: { report } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ from: '2026-04-01', to: '2026-12-31', page: '2' }) } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideComponent(CancellationsComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(CancellationsComponent).componentInstance;
    page.ngOnInit();
    expect(report).toHaveBeenCalledOnceWith('2026-04-01', '2026-12-31');
    expect(page.pg.page).toBe(2);
    expect(navigate).not.toHaveBeenCalled();
    page.from = '2026-05-01';
    page.show();
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ from: '2026-05-01', to: '2026-12-31', page: null });

    // CAN-06 (1 Jan 2027): an empty day was sent all the same, and the framework's "The value '' is invalid." came back.
    report.calls.reset();
    page.to = '';
    page.show();
    expect(report).not.toHaveBeenCalled();
    expect([page.error, page.report, page.failed]).toEqual(['Choose the first and last day.', null, '']);
    page.to = '2026-12-31';
    page.show();
    expect(report).toHaveBeenCalledTimes(1);
    expect(page.error).toBe('');

    // CAN-01, CAN-02: from the refunds that count, not from a link to one
    const word = (refunded: number, refundLeft: number) => page.refundWord({ refunded, refundLeft } as any);
    expect([word(0, 500), word(200, 300), word(500, 0), word(0, 0)]).toEqual(['Still to pay', 'Partly paid', 'Recorded', 'Nothing to pay']);
  });
});
