import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { SpecialdatesComponent } from './specialdates.component';
import { SpecialdatesService } from 'src/app/shared/services/specialdates.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { ToastService } from 'src/app/shared/services/toast.service';

// Saving before the saved dates arrived posted an empty list and wiped every special date of the year.
describe('SpecialdatesComponent Save lock', () => {
  let calendar: Subject<any>;
  let dates: Subject<any>;
  let service: jasmine.SpyObj<any>;
  let page: SpecialdatesComponent;

  beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 7, roleId: 1 } }));
    calendar = new Subject(); dates = new Subject();
    service = jasmine.createSpyObj('SpecialdatesService', ['calenderdates', 'specialdates', 'postspecialdates']);
    service.calenderdates.and.callFake(() => (calendar = new Subject()));
    service.specialdates.and.callFake(() => (dates = new Subject()));
    service.postspecialdates.and.callFake(() => new Subject());
    TestBed.configureTestingModule({ providers: [
      { provide: PermissionService, useValue: {} },
      { provide: SpecialdatesService, useValue: service },
      { provide: ModalService, useValue: {} },
      { provide: ToastService, useValue: { success: () => {} } },
    ] });
    page = TestBed.runInInjectionContext(() => new SpecialdatesComponent());
    page.ngOnInit();
  });

  afterEach(() => localStorage.removeItem('user'));

  it('stays off until both the year and the saved dates have arrived', () => {
    expect(page.canSave).toBeFalse();
    page.post();
    expect(service.postspecialdates).not.toHaveBeenCalled();

    calendar.next([]);
    expect(page.canSave).toBeFalse();
    dates.next([{ date: '2026-12-25' }]);
    expect(page.canSave).toBeTrue();
  });

  it('stays off when either list failed, until a reload brings both back', () => {
    calendar.next([]);
    dates.error(new Error('offline'));
    expect(page.loadFailed).toContain('Please try again.');
    expect(page.canSave).toBeFalse();

    page.reload();
    expect(page.canSave).toBeFalse();
    calendar.next([]);
    dates.next([]);
    expect(page.canSave).toBeTrue();
  });

  it('posts the saved dates it loaded, and is off while a save is on its way', () => {
    calendar.next([]);
    dates.next([{ date: '2026-12-25' }, { date: '2026-12-25' }]);
    page.post();
    expect(service.postspecialdates).toHaveBeenCalledTimes(1);
    expect(service.postspecialdates.calls.mostRecent().args[0].dates).toEqual(['2026-12-25']);
    expect(page.canSave).toBeFalse();
    page.post();
    expect(service.postspecialdates).toHaveBeenCalledTimes(1);
  });
});
