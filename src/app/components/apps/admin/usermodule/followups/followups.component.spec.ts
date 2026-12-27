import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { FollowupsComponent } from './followups.component';

// UI-08: Follow-ups went back to Today, page 1, after Back.
describe('FollowupsComponent (which list is open)', () => {
  let page: FollowupsComponent;
  let service: jasmine.SpyObj<FollowUpsService>;
  let router: jasmine.SpyObj<Router>;

  function open(address: Record<string, string>, total: number): void {
    service = jasmine.createSpyObj<FollowUpsService>('FollowUpsService', ['list', 'summary']);
    service.summary.and.returnValue(of({} as any));
    service.list.and.callFake((_view, n, size = 25) => of({ items: (n - 1) * size < total ? [{ followUpId: n } as any] : [], total }));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: FollowUpsService, useValue: service },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
        { provide: ModalService, useValue: {} }, { provide: ToastService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(FollowupsComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(FollowupsComponent).componentInstance;
    page.ngOnInit();
  }
  const written = () => router.navigate.calls.mostRecent().args[1]!.queryParams;

  it('opens on the tab and page the address names, else on Today', () => {
    open({ tab: 'overdue', page: '2' }, 60);
    expect(service.list).toHaveBeenCalledOnceWith('overdue', 2, page.pageSize);
    expect(router.navigate).not.toHaveBeenCalled();
    open({ tab: 'nonsense' }, 60);
    expect(service.list).toHaveBeenCalledOnceWith('today', 1, page.pageSize);
    expect(written()).toEqual({ tab: null, page: null });
  });

  it('keeps the tab and page in the address', () => {
    open({}, 60);
    page.setView('done');
    expect(written()).toEqual({ tab: 'done', page: null });
    page.load(2);
    expect(written()).toEqual({ tab: 'done', page: '2' });
    page.setView('today');
    expect(written()).toEqual({ tab: null, page: null });
  });

  it('shows the page before when the last follow-up of the last page was done, not an empty list', () => {
    open({ page: '3' }, 50);   // 25 a page: the third page has just become empty
    expect(page.page).toBe(2);
    expect(page.rows.length).toBe(1);
    expect(written()).toEqual({ tab: null, page: '2' });
  });
});
