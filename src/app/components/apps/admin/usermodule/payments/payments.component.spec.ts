import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PaymentsComponent } from './payments.component';

// UI-08: Payments forgot which bookings were listed, and what was searched for, after Back.
describe('PaymentsComponent (what is listed)', () => {
  let page: PaymentsComponent;
  let service: jasmine.SpyObj<PaymentsService>;
  let router: jasmine.SpyObj<Router>;

  function open(address: Record<string, string>): void {
    service = jasmine.createSpyObj<PaymentsService>('PaymentsService', ['outstanding', 'eventSearch']);
    service.outstanding.and.returnValue(of([]));
    service.eventSearch.and.returnValue(of([{ eventsId: 7 } as any]));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: PaymentsService, useValue: service },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(PaymentsComponent, { set: { template: '', styleUrls: [] } });
    const fixture = TestBed.createComponent(PaymentsComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();   // starts the page once; started by hand, tick() started it again
  }
  const written = () => router.navigate.calls.mostRecent().args[1]!.queryParams;

  it('opens on the status, page and search the address names', () => {
    open({ tab: 'Part paid', page: '2', q: 'Asha' });
    expect(page.show).toBe('Part paid');
    expect(page.pg.page).toBe(2);
    expect(service.eventSearch).toHaveBeenCalledOnceWith('Asha');
    expect(page.choices.length).toBe(1);
    open({ tab: 'Paid' });
    expect(page.show).toBe('all');
    expect(service.eventSearch).not.toHaveBeenCalled();
  });

  it('keeps them in the address, and starts another status on its first page', fakeAsync(() => {
    open({});
    page.setPage(3);
    expect(written()).toEqual({ tab: null, q: null, page: '3' });
    page.setShow('Overdue');
    expect(written()).toEqual({ tab: 'Overdue', q: null, page: null });
    page.onTerm('Asha ');
    tick(300);
    expect(written()).toEqual({ tab: 'Overdue', q: 'Asha', page: null });
  }));
});
