import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { OperationsService } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { OperationsDayComponent } from './operations-day.component';

// Review, UI improvement 10 (14 Dec 2026): ticks made by colleagues on other phones showed only after a manual reload.
describe('OperationsDayComponent refresh', () => {
  it('reads the day again once a minute, but not while a tick here is on its way', () => {
    const api = jasmine.createSpyObj<OperationsService>('OperationsService', ['day']);
    api.day.and.returnValue(of({ date: '2026-12-14', events: [], tasks: [] } as any));
    TestBed.configureTestingModule({
      providers: [
        { provide: OperationsService, useValue: api },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(OperationsDayComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(OperationsDayComponent).componentInstance;
    page.load();
    expect(api.day).toHaveBeenCalledTimes(1);
    const start = Date.now();

    page.refreshIfDue(start + 30_000);
    expect(api.day).toHaveBeenCalledTimes(1);   // not yet a minute
    page.busy.add(4);
    page.refreshIfDue(start + 61_000);
    expect(api.day).toHaveBeenCalledTimes(1);   // a tick is on its way
    page.busy.clear();
    page.refreshIfDue(start + 61_000);
    expect(api.day).toHaveBeenCalledTimes(2);
    expect(page.updatedAt).not.toBeNull();
  });
});
