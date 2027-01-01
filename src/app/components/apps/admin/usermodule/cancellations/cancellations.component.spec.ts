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
  });
});
