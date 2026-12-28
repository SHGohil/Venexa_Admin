import { DestroyRef, EnvironmentInjector, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { ListAddress } from './list-address';

// UI-08: a list forgot its search and tab after Back.
describe('ListAddress', () => {
  let router: jasmine.SpyObj<Router>;
  let page: EnvironmentInjector;

  function open(params: Record<string, string>): ListAddress {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    page = createEnvironmentInjector([
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } },
    ], TestBed.inject(EnvironmentInjector));
    page.get(DestroyRef);
    return runInInjectionContext(page, () => new ListAddress());
  }

  it('reads what the address names, and nothing else', () => {
    const address = open({ q: 'Asha', page: '3', from: '2026-12-01', to: 'tomorrow' });
    expect(address.text('q')).toBe('Asha');
    expect(address.text('tab')).toBe('');
    expect(address.page).toBe(3);
    expect(address.day('from')).toBe('2026-12-01');
    expect(address.day('to')).toBe('');
    for (const wrong of ['0', '-2', 'x', '']) { expect(open({ page: wrong }).page).withContext(wrong).toBe(1); }
    expect(open({ page: '2.9' }).page).toBe(2);
  });

  it('writes what is shown over the address, without the empty values, page 1 and a jump to the top', () => {
    const address = open({});
    address.remember({ tab: 'Issued', q: '', hall: null, page: 1 });
    expect(router.navigate).toHaveBeenCalledOnceWith([], jasmine.objectContaining({
      replaceUrl: true, scroll: 'manual', queryParams: { tab: 'Issued', q: null, hall: null, page: null },
    }));
    address.remember({ tab: 'Issued', q: '', hall: 4, page: 2 });
    expect(router.navigate.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: 'Issued', q: null, hall: '4', page: '2' });
  });

  it('goes to the top only when asked to', () => {
    const address = open({});
    address.remember({ page: 2 }, true);
    expect(router.navigate.calls.mostRecent().args[1]!.scroll).toBe('after-transition');
    address.remember({ page: 3 });
    expect(router.navigate.calls.mostRecent().args[1]!.scroll).toBe('manual');
  });

  it('writes nothing while the address already says it', () => {
    const plain = open({});
    plain.remember({ tab: null, q: '', page: 1 });
    expect(router.navigate).not.toHaveBeenCalled();
    const back = open({ q: 'Asha', page: '3' });
    back.remember({ q: 'Asha', page: 3 });
    expect(router.navigate).not.toHaveBeenCalled();
    back.remember({ q: '', page: 1 });
    back.remember({ q: '', page: 1 });
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('writes nothing once the page was left, so a late answer does not bring the person back', () => {
    const address = open({});
    page.destroy();
    address.remember({ q: 'Asha', page: 1 });
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
