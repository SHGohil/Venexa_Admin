import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { OperationsService } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { OperationsDayComponent } from './operations-day.component';

// Review, UI improvement 10 (14 Dec 2026): ticks made by colleagues on other phones showed only after a manual reload.
describe('OperationsDayComponent refresh', () => {
  const open = () => {
    const api = jasmine.createSpyObj<OperationsService>('OperationsService', ['day']);
    api.day.and.returnValue(of({ date: '2026-12-29', events: [], tasks: [] } as any));
    TestBed.configureTestingModule({
      providers: [
        { provide: OperationsService, useValue: api },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(OperationsDayComponent, { set: { template: '', styleUrls: [] } });
    return { api, page: TestBed.createComponent(OperationsDayComponent).componentInstance };
  };

  // OPS-07: an emptied day box became the day, and the arrows then asked for NaN-NaN-NaN.
  it('keeps the day when the day box is emptied or its year is still being typed', () => {
    const { api, page } = open();
    page.pick('2026-12-29');
    api.day.calls.reset();
    page.pick('');
    page.pick('0002-12-29');
    expect(page.date).toBe('2026-12-29');
    expect(api.day).not.toHaveBeenCalled();
    page.move(1);
    expect(page.date).toBe('2026-12-30');
    expect(api.day).toHaveBeenCalledOnceWith('2026-12-30', false);
  });

  it('a line that ends after midnight is on, not over (OPS-02)', () => {
    const { page } = open();
    page.nowHm = '23:45';
    expect(page.phase([{ startTime: '23:30', endTime: '00:30', title: 'Guests leave' }] as any, 0)).toBe('now');
    expect(page.phase([{ startTime: '22:30', endTime: '23:30', title: 'Dessert' }] as any, 0)).toBe('past');
  });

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
