import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { BillingService, RateItem } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { RateCardComponent } from './rate-card.component';

// RATE-01 to RATE-06 (1 Jan 2027)
describe('the rate card', () => {
  const item = (more: Partial<RateItem> = {}): RateItem => ({ rateItemId: 1, name: 'Hall rent', category: 'Halls', unit: 'event', unitPrice: 1200, gstRate: 18, sacCode: null, isActive: true, ...more } as RateItem);
  let calls: string[];
  const setUp = (items: RateItem[], uses = { packages: [] as string[], seasonalPrices: [] as string[] }) => {
    calls = [];
    TestBed.configureTestingModule({
      declarations: [RateCardComponent],
      providers: [
        { provide: BillingService, useValue: { rateItems: () => of(items), rateItemUses: () => of(uses),
          updateRateItem: (_: number, b: any) => { calls.push(`update ${b.unitPrice} ${b.isActive}`); return of(undefined); }, deleteRateItem: () => { calls.push('delete'); return of(undefined); } } },
        { provide: ModalService, useValue: { open: () => {} } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    }).overrideTemplate(RateCardComponent, '');
    const c = TestBed.createComponent(RateCardComponent).componentInstance;
    c.ngOnInit();
    return c;
  };
  const answer = (yes: boolean) => spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: yes }) as any);

  it('offers to retire an item that a package uses, and never deletes it', async () => {
    const asked = answer(true);
    setUp([item()], { packages: ['Gold', 'Silver'], seasonalPrices: [] }).remove(item());
    await Promise.resolve();
    expect((asked.calls.mostRecent().args[0] as any).text).toContain('the packages "Gold", "Silver"');
    expect(calls).toEqual(['update 1200 false']);
  });

  it('names the seasonal prices that go with the item', async () => {
    const asked = answer(true);
    setUp([item()], { packages: [], seasonalPrices: ['Wedding season'] }).remove(item());
    await Promise.resolve();
    expect((asked.calls.mostRecent().args[0] as any).text).toContain('The seasonal price "Wedding season" for this item will be deleted too.');
    expect(calls).toEqual(['delete']);
  });

  it('asks for the price of a new item, and takes a 0 that was typed', () => {
    const c = setUp([]);
    c.openNew(null);
    const price = c.form.controls.unitPrice;
    expect(price.hasError('required')).toBeTrue();
    price.setValue(0);
    expect(price.valid).toBeTrue();
    price.setValue(200000000);
    expect(price.hasError('max')).toBeTrue();
  });

  it('suggests the categories in use and shows one group whatever the capitals', () => {
    const c = setUp([item(), item({ rateItemId: 2, category: 'Food' }), item({ rateItemId: 3, category: 'food' }), item({ rateItemId: 4, category: null })]);
    expect(c.categories).toEqual(['Halls', 'Food']);
    expect(c.groups.map(g => `${g.name} ${g.items.length}`)).toEqual(['Halls 1', 'Food 2', 'Other 1']);
  });

  it('offers the unit the item has, only while that item is open', () => {
    const c = setUp([]);
    c.openEdit(item({ unit: 'person' }), null);
    expect(c.units).toContain('person');
    c.openNew(null);
    expect(c.units).not.toContain('person');
  });
});
