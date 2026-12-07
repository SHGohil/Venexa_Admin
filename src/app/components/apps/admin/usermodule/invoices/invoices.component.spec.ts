import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { InvoicesComponent } from './invoices.component';

// A slow answer for an earlier search must not replace the list for what is typed now.
describe('InvoicesComponent (search)', () => {
  let component: InvoicesComponent;
  let answers: Subject<{ items: InvoiceRow[]; total: number }>[];

  beforeEach(() => {
    answers = [];
    const billing = jasmine.createSpyObj<BillingService>('BillingService', ['invoices']);
    billing.invoices.and.callFake(() => { const s = new Subject<{ items: InvoiceRow[]; total: number }>(); answers.push(s); return s.asObservable(); });
    TestBed.configureTestingModule({
      providers: [
        { provide: BillingService, useValue: billing },
        { provide: Router, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(InvoicesComponent, { set: { template: '', styleUrls: [] } });
    component = TestBed.createComponent(InvoicesComponent).componentInstance;
    component.ngOnInit();
  });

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
    answers[1].next({ items: [{ number: 'X-1' } as InvoiceRow], total: 1 });
    expect(component.rows.length).toBe(1);
  });
});
