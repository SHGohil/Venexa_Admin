import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { ToastService } from 'src/app/shared/services/toast.service';
import { EInvoicePanelComponent } from './einvoice-panel.component';

describe('EInvoicePanelComponent', () => {
  const api = environment.backendAPIURL;
  let component: EInvoicePanelComponent;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EInvoicePanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
      ],
    });
    const fixture = TestBed.createComponent(EInvoicePanelComponent);
    component = fixture.componentInstance;
    component.kind = 'Invoices';
    component.id = 7;
    component.number = 'INV/2026-27/0007';
    component.status = 'Pending';
    component.canRecord = true;
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('fills the fields from the IRP\'s answer pasted whole', () => {
    component.openRecord();
    component.pasted = JSON.stringify({ Status: 1, Data: { AckNo: 112610012345678, AckDt: '2026-12-09 14:05:00', Irn: 'ab'.repeat(32), SignedQRCode: 'a.b.c' } });
    component.readPasted();
    expect(component.answer).toEqual({ irn: 'ab'.repeat(32), ackNumber: '112610012345678', ackDate: '2026-12-09T14:05', signedQrCode: 'a.b.c' });
    expect(component.error).toBeNull();

    component.pasted = 'not json';
    component.readPasted();
    expect(component.error).toContain('not the IRP');
  });

  it('sends the answer and shows the API\'s reason when it is refused', () => {
    const recorded = jasmine.createSpy('recorded');
    component.recorded.subscribe(recorded);
    component.openRecord();
    component.save();
    expect(component.error).toContain('Fill in');   // nothing sent yet

    component.answer = { irn: ' ' + 'ab'.repeat(32) + ' ', ackNumber: '1126', ackDate: '', signedQrCode: 'a.b.c' };
    component.save();
    let req = backend.expectOne(`${api}/Invoices/7/irn`);
    expect(req.request.body).toEqual({ irn: 'ab'.repeat(32), ackNumber: '1126', ackDate: null, signedQrCode: 'a.b.c' });
    req.flush('The signed QR code is for document INV/2026-27/0008, not INV/2026-27/0007.', { status: 400, statusText: 'Bad Request' });
    expect(component.error).toContain('INV/2026-27/0008');
    expect(recorded).not.toHaveBeenCalled();

    component.save();
    req = backend.expectOne(`${api}/Invoices/7/irn`);
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(recorded).toHaveBeenCalled();
    expect(component.recording).toBeFalse();
  });

  it('asks for the PIN code when the customer\'s address lacks one, and sends it with the next try', async () => {
    component.download();
    backend.expectOne(r => r.url === `${api}/Invoices/7/einvoice`)
      .flush(new Blob(['The customer\'s address has no 6-digit PIN code: type it in.']), { status: 400, statusText: 'Bad Request' });
    await new Promise(resolve => setTimeout(resolve, 50));   // the reason is read out of the blob
    expect(component.askAddress).toBeTrue();

    component.pin = '411045';
    component.download();
    const retry = backend.expectOne(r => r.url === `${api}/Invoices/7/einvoice`);
    expect(retry.request.params.get('pin')).toBe('411045');
    retry.flush(new Blob(['Say which city or town the customer is in.']), { status: 400, statusText: 'Bad Request' });
    await new Promise(resolve => setTimeout(resolve, 50));   // the reason is read out of the blob
    expect(component.problem).toContain('city or town');
  });
});
