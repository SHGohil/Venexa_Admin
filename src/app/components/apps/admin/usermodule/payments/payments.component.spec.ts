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

  // PAY-05 (1 Jan 2027): the answers stayed on top of the list until the text was removed.
  it('closes the answers of the search when the person goes elsewhere, and keeps the text', fakeAsync(() => {
    open({ q: 'Asha' });
    expect(page.answersOpen).withContext('after Back').toBeTrue();
    const finder = document.createElement('div'), choice = document.createElement('button'), other = document.createElement('p');
    finder.className = 'pay-find';
    finder.append(choice);
    page.closeAnswers(choice);
    page.leftFinder({ relatedTarget: choice } as any);
    page.leftFinder({ relatedTarget: null } as any);   // another window was opened
    expect(page.answersOpen).toBeTrue();
    page.leftFinder({ relatedTarget: other } as any);
    expect(page.answersOpen).toBeFalse();
    page.onTerm('Ash');
    tick(300);
    expect(page.answersOpen).toBeTrue();
    page.closeAnswers(other);
    expect([page.answersOpen, page.term, page.choices.length]).toEqual([false, 'Ash', 1]);
  }));
});
