import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { VendorsComponent } from './vendors.component';

// UI-12 (23 Dec 2026): with a wrong email, GSTIN and PAN together only the GSTIN was mentioned, below the form, and no field was marked.
describe('VendorsComponent: add or change a vendor', () => {
  const api = `${environment.backendAPIURL}/Vendors`;
  let fixture: ComponentFixture<VendorsComponent>;
  let backend: HttpTestingController;
  const vendor = {
    vendorId: 2, name: 'Shree Decorators', category: 'Decor', contactName: null, phone: '9811112222', email: null, address: null, gstin: '36AAACD1234E1Z5', pan: 'AAACD1234E',
    notes: null, isActive: false, bills: 1, billed: 100, owed: 0, advances: 0,
  };

  const text = (el: Element | null | undefined) => ((el as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim();
  const box = () => document.querySelector('.cdk-dialog-container');
  const press = (where: ParentNode, name: string) => {
    [...where.querySelectorAll('button')].find(b => text(b) === name)!.click();
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const input = document.getElementById(id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  };
  const said = () => Object.fromEntries([...box()!.querySelectorAll('.ui-field')].filter(f => f.querySelector('.ui-err')).map(f => [f.querySelector('input, select')!.id, text(f.querySelector('.ui-err'))]));
  /** The other vendors with the GSTIN just typed. */
  const twins = (...names: string[]) => { backend.expectOne(r => r.url === `${api}/same-gstin`).flush(names); fixture.detectChanges(); };
  const settle = () => new Promise(done => setTimeout(done));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [VendorsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) }],
    });
    spyOn(TestBed.inject(PermissionService), 'has').and.returnValue(true);
    fixture = TestBed.createComponent(VendorsComponent);
    backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    backend.expectOne(`${api}/options`).flush({ categories: ['Decor', 'Catering'], tdsSections: [] });
    backend.expectOne(r => r.url === api).flush([vendor]);
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.inject(ModalService).dismissAll();
    backend.verify();
  });

  it('says what is wrong under every field at once, marks each and puts the cursor in the first', async () => {
    press(fixture.nativeElement, 'Add a vendor');
    expect(text(box()!.querySelector('.ui-modal-title'))).toBe('New vendor');
    expect([...box()!.querySelectorAll('label')].map(text).filter(l => l.endsWith('*'))).toEqual(['Name *', 'Supplies *']);
    expect(said()).toEqual({});

    type('vnEmail', 'nope');
    type('vnGstin', '123');
    type('vnPan', 'xx');
    press(box()!, 'Save');
    await settle();
    expect(said()).toEqual({ vnName: 'Give the vendor\'s name.', vnEmail: 'Enter a valid email address.', vnGstin: '15 characters, like 27ABCDE1234F1Z5.', vnPan: '10 characters, like ABCDE1234F.' });
    for (const id of Object.keys(said())) { expect(document.getElementById(id)!.getAttribute('aria-invalid')).withContext(id).toBe('true'); }
    expect(document.activeElement?.id).toBe('vnName');
  });

  it('refuses a PAN that is not the one in the GSTIN, whichever was typed last, and takes both in small letters', () => {
    press(fixture.nativeElement, 'Add a vendor');
    type('vnName', 'DJ Neel');
    type('vnPan', 'abcde1234f');
    type('vnGstin', '36AAACD1234E1Z5');
    twins();
    expect(said()).toEqual({ vnPan: 'Not the PAN in the GSTIN (its characters 3 to 12).' });
    type('vnGstin', '27abcde1234f1z5');
    twins();
    expect(said()).toEqual({});

    press(box()!, 'Save');
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === api);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ name: 'DJ Neel', category: 'Decor', pan: 'abcde1234f' }));
    sent.flush({});
    backend.expectOne(r => r.method === 'GET' && r.url === api).flush([vendor]);
    expect(box()).toBeNull();
  });

  it('opens a vendor with its details, and keeps the window and the text when the API refuses', () => {
    press(fixture.nativeElement, 'Change');
    expect(text(box()!.querySelector('.ui-modal-title'))).toBe('Shree Decorators');
    expect((document.getElementById('vnActive') as HTMLInputElement).checked).toBeFalse();
    type('vnName', 'DJ Neel');
    press(box()!, 'Save');
    const sent = backend.expectOne(`${api}/2`);
    expect(sent.request.method).toBe('PUT');
    expect(sent.request.body).toEqual(jasmine.objectContaining({ name: 'DJ Neel', phone: '9811112222', gstin: '36AAACD1234E1Z5', isActive: false }));
    sent.flush('There is already a vendor called DJ Neel.', { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(text(box()!.querySelector('[role="alert"]'))).toBe('There is already a vendor called DJ Neel.');
    expect((document.getElementById('vnName') as HTMLInputElement).value).toBe('DJ Neel');
  });

  // VEN-01: the last box gave its value only when it was left, so Enter saved the vendor without it
  it('saves what is in the box the cursor is still in, and checks it first', () => {
    const typeOnly = (id: string, value: string) => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    press(fixture.nativeElement, 'Add a vendor');
    type('vnName', 'DJ Neel');
    typeOnly('vnEmail', 'nee');
    expect(said()).withContext('nothing is said while typing').toEqual({});
    press(box()!, 'Save');
    expect(said()).toEqual({ vnEmail: 'Enter a valid email address.' });
    backend.expectNone(r => r.method === 'POST');

    typeOnly('vnEmail', 'neel@example.com');
    press(box()!, 'Save');
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === api);
    expect(sent.request.body.email).toBe('neel@example.com');
  });

  it('refuses a state code that does not exist and a phone number that is none (VEN-06, VEN-07)', () => {
    press(fixture.nativeElement, 'Add a vendor');
    type('vnPhone', 'call me');
    type('vnGstin', '00ABCDE1234F1Z5');
    expect(said()).toEqual({ vnPhone: 'Enter a phone number of 7 to 15 digits.', vnGstin: 'The first two digits of a GSTIN are the state code; there is no state 00.' });
    for (const code of ['25', '28', '39', '40', '98']) {
      type('vnGstin', code + 'ABCDE1234F1Z5');
      expect(said()['vnGstin']).withContext(code).toContain('no state ' + code);
    }
    for (const code of ['01', '24', '27', '38', '97']) {
      type('vnGstin', code + 'ABCDE1234F1Z5');
      twins();
      expect(said()['vnGstin']).withContext(code).toBeUndefined();
    }
  });

  it('names the other vendor with the same GSTIN, and saves only when Save is pressed once more (VEN-05)', () => {
    press(fixture.nativeElement, 'Add a vendor');
    type('vnName', 'Decor Two');
    type('vnGstin', '36AAACD1234E1Z5');
    twins('Shree Decorators');
    expect(text(box()!.querySelector('.vn-twins'))).toContain('Shree Decorators already has this GSTIN');
    press(box()!, 'Save');
    backend.expectNone(r => r.method === 'POST');
    expect(text(box()!.querySelector('.vn-twins'))).toContain('Press Save again to keep both.');
    press(box()!, 'Save');
    backend.expectOne(r => r.method === 'POST' && r.url === api);

    press(box()!, 'Cancel');
  });

  it('downloads the days on the page, not the ones typed since (VEN-08), and asks for both days', () => {
    const page = fixture.componentInstance;
    page.from = '2026-12-01';
    page.to = '2026-12-31';
    page.setTab('tds');
    backend.expectOne(r => r.url === `${api}/tds` && r.params.get('from') === '2026-12-01').flush([]);
    page.from = '2025-01-01';
    page.download('tds');
    const file = backend.expectOne(r => r.url === `${api}/tds` && r.params.get('format') === 'csv');
    expect([file.request.params.get('from'), file.request.params.get('to')]).toEqual(['2026-12-01', '2026-12-31']);

    page.to = '';
    page.show();
    expect(page.failed).toBe('Choose the first and last day.');
    expect(page.refused).toBeTrue();
  });

  it('asks the API for a page of vendors, and goes back to the last one when the page is gone (VEN-09)', () => {
    const page = fixture.componentInstance;
    page.turn(4);
    backend.expectOne(r => r.url === api && r.params.get('page') === '4').flush([], { headers: { 'X-Total-Count': '26' } });
    backend.expectOne(r => r.url === api && r.params.get('page') === String(Math.min(3, Math.ceil(26 / page.pg.size)))).flush([vendor], { headers: { 'X-Total-Count': '26' } });
    fixture.detectChanges();
    expect(text(fixture.nativeElement.querySelector('app-pager'))).toContain('of 26');
  });

  // UI-31 (24 Dec 2026): a search that found nothing said "No vendors yet", as if the list were empty.
  it('says that a search found nothing, and clears it, instead of saying there are no vendors', () => {
    const empty = () => text(fixture.nativeElement.querySelector('app-empty-state'));
    fixture.componentInstance.search = ' zzzz ';
    fixture.componentInstance.load();
    backend.expectOne(r => r.url === api && r.params.get('search') === 'zzzz').flush([]);
    fixture.detectChanges();
    expect(empty()).toContain('No vendors match your search');
    expect(empty()).not.toContain('No vendors yet');

    press(fixture.nativeElement, 'Clear the search');
    const again = backend.expectOne(r => r.url === api);
    expect(again.request.params.get('search') ?? '').toBe('');
    again.flush([]);
    fixture.detectChanges();
    expect(fixture.componentInstance.search).toBe('');
    expect(empty()).toContain('No vendors yet');
  });
});

// VEN-10 (1 Jan 2027): Back from a booking opened on Event margin came back to the vendor list and this month
describe('VendorsComponent: its address', () => {
  const api = `${environment.backendAPIURL}/Vendors`;

  it('opens the tab, the days and the page the address names, and keeps them there', () => {
    TestBed.configureTestingModule({
      imports: [VendorsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ tab: 'margin', from: '2026-12-01', to: '2026-12-31', page: '2' }) } } }],
    });
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(VendorsComponent);
    const backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    backend.expectOne(r => r.url === `${api}/margin` && r.params.get('from') === '2026-12-01' && r.params.get('to') === '2026-12-31').flush([]);
    expect([page.tab, page.pg.page]).toEqual(['margin', 2]);

    page.setTab('vendors');
    expect(go.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: null, q: null, off: null, from: null, to: null, page: null });
    page.search = 'decor';
    page.show();
    expect(go.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: null, q: 'decor', off: null, from: null, to: null, page: null });
  });
});
