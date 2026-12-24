import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
    expect(said()).toEqual({ vnPan: 'Not the PAN in the GSTIN (its characters 3 to 12).' });
    type('vnGstin', '27abcde1234f1z5');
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
