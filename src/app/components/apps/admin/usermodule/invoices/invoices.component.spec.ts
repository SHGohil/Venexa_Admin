import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { InvoicesComponent } from './invoices.component';

// A slow answer for an earlier search must not replace the list for what is typed now.
describe('InvoicesComponent (search)', () => {
  let component: InvoicesComponent;
  let answers: Subject<{ items: InvoiceRow[]; total: number }>[];
  let billing: jasmine.SpyObj<BillingService>;
  let router: jasmine.SpyObj<Router>;

  function open(address: Record<string, string>): void {
    answers = [];
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['invoices']);
    billing.invoices.and.callFake(() => { const s = new Subject<{ items: InvoiceRow[]; total: number }>(); answers.push(s); return s.asObservable(); });
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: BillingService, useValue: billing },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(InvoicesComponent, { set: { template: '', styleUrls: [] } });
    component = TestBed.createComponent(InvoicesComponent).componentInstance;
    component.ngOnInit();
  }

  beforeEach(() => open({}));

  it('shows the newest request only, even when an older answer arrives last', () => {
    component.search = 'A';
    component.load(1);
    component.search = 'AB';
    component.load(1);
    answers[2].next({ items: [{ number: 'AB-1' } as InvoiceRow], total: 1 });
    answers[1].next({ items: [{ number: 'A-1' } as InvoiceRow, { number: 'A-2' } as InvoiceRow], total: 2 });
    expect(component.rows.map(r => r.number)).toEqual(['AB-1']);
    expect(component.total).toBe(1);
    expect(component.loading).toBeFalse();
  });

  it('keeps loading after a failed request', () => {
    answers[0].error({ status: 500 });
    expect(component.loading).toBeFalse();
    component.load(2);
    answers[1].next({ items: [{ number: 'X-1' } as InvoiceRow], total: component.pageSize + 1 });
    expect(component.rows.length).toBe(1);
  });

  it('opens on the tab, search and page the address names, and keeps them there (UI-08)', () => {
    open({ tab: 'Issued', q: 'Asha', page: '2' });
    expect(billing.invoices).toHaveBeenCalledOnceWith('Issued', 'Asha', 2, component.pageSize);
    expect(router.navigate).not.toHaveBeenCalled();
    component.setStatus('Cancelled');
    expect(router.navigate.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: 'Cancelled', q: 'Asha', page: null });
    open({ tab: 'Nonsense' });
    expect(component.status).toBe('');
  });

  it('shows the last page when the address names one that is no longer there', () => {
    open({ page: '9' });
    answers[0].next({ items: [], total: component.pageSize + 1 });
    expect(billing.invoices.calls.mostRecent().args[2]).toBe(2);
    answers[1].next({ items: [{ number: 'X-1' } as InvoiceRow], total: component.pageSize + 1 });
    expect(component.rows.length).toBe(1);
    expect(component.loading).toBeFalse();
  });
});
