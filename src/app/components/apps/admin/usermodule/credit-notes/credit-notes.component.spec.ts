import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { CreditNotesComponent } from './credit-notes.component';

/** Review UI-3 (10 Dec 2026): the dialog could issue figures other than the ones it showed, and a failed load showed ₹0 credited as fact. */
describe('CreditNotesComponent', () => {
  const api = environment.backendAPIURL;
  let component: CreditNotesComponent;
  let backend: HttpTestingController;

  const preview = (total: number) => ({
    intraState: true, lines: [], totals: { subtotal: total, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total }, remaining: 118000, fits: true, problem: null,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CreditNotesComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => true } }],
    });
    component = TestBed.createComponent(CreditNotesComponent).componentInstance;
    component.invoice = { invoiceId: 7, status: 'Issued', total: 118000, lines: [
      { description: 'Hall rent', sacCode: '997212', unit: 'event', quantity: 1, unitPrice: 100000, discountPercent: 0, gstRate: 18 },
    ] } as any;
    backend = TestBed.inject(HttpTestingController);
  });

  const open = (left = [1]) => { component.open(); backend.expectOne(r => r.url === `${api}/CreditNotes/left`).flush(left); };

  afterEach(() => backend.verify());

  // CN-02, CN-03 (1 Jan 2027): too many and a minus quantity went through without a word.
  it('refuses more than is left and a minus quantity at once, without asking for figures', fakeAsync(() => {
    open([0.5]);
    component.reason = 'Goodwill';
    for (const [quantity, message] of [[1, 'Only 0.5 left to credit.'], [-10, 'The quantity cannot be less than 0.']] as const) {
      component.rows[0].quantity = quantity;
      component.touch();
      tick(300);
      expect(component.wrong(component.rows[0], 'quantity')).toBe(message);
      expect(component.canSave).toBeFalse();
    }
    component.rows[0].left = 1;
    component.rows[0].quantity = 2;
    expect(component.wrong(component.rows[0], 'quantity')).toBe('The invoice had only 1.');
  }));

  // CN-04: an added line was called "Line 1" and refused before anything could be typed.
  it('marks what is missing in an added line once Issue is pressed, and numbers lines as on the screen', fakeAsync(() => {
    open();
    component.reason = 'Goodwill';
    component.addLine();
    tick(300);                                     // nothing asked: the line is not filled in yet
    expect(component.wrong(component.rows[1], 'description')).toBe('');
    component.save();
    tick(300);
    expect(component.wrong(component.rows[1], 'description')).toContain('Say what is being credited');
    expect(component.wrong(component.rows[1], 'unitPrice')).toBe('Enter the rate.');

    Object.assign(component.rows[1], { description: 'Discount', unitPrice: 500 });
    component.touch();
    tick(300);
    backend.expectOne(`${api}/CreditNotes/preview`).flush('Line 1: the description is too long.', { status: 400, statusText: 'Bad Request' });
    expect(component.previewError).toContain('Line 2:');
  }));

  // CN-01: a line of your own had no SAC code.
  it('gives an added line the SAC code the invoice charged at its GST rate', fakeAsync(() => {
    component.invoice.lines.push({ ...component.invoice.lines[0], description: 'Plate', sacCode: '996334', gstRate: 5 });
    open([1, 1]);
    component.addLine();
    expect(component.rows[2].sacCode).toBe('997212');
    component.rows[2].gstRate = 5;
    component.rateChosen(component.rows[2]);
    expect(component.rows[2].sacCode).toBe('996334');
    tick(300);
  }));

  it('ignores a slow older preview and issues only once the figures on screen are the previewed ones', fakeAsync(() => {
    open();
    component.reason = 'Goodwill';
    component.rows[0].quantity = 1;
    component.touch();
    tick(300);
    const first = backend.expectOne(`${api}/CreditNotes/preview`);
    component.addLine();
    component.rows[1].description = 'Extra discount';
    component.rows[1].unitPrice = 5000;
    component.touch();
    tick(300);
    const second = backend.expectOne(`${api}/CreditNotes/preview`);

    second.flush(preview(123900));
    first.flush(preview(118000));                 // arrives last, but is the older answer
    expect(component.preview!.totals.total).toBe(123900);
    expect(component.canSave).toBeTrue();

    component.rows[1].unitPrice = 6000;           // changed after the preview: Issue waits for the new one
    component.touch();
    expect(component.canSave).toBeFalse();
    tick(300);
    backend.expectOne(`${api}/CreditNotes/preview`).flush(preview(125080));
    expect(component.canSave).toBeTrue();
  }));

  // Review N-FE-7 (12 Dec 2026): Issue clicked again after a lost answer issued a second numbered credit note.
  it('sends the same request id when Issue is tried again in one dialog, and a new one for the next dialog', fakeAsync(() => {
    const issue = () => {
      component.save();
      return backend.expectOne(r => r.method === 'POST' && r.url === `${api}/CreditNotes`);
    };
    open();
    component.reason = 'Goodwill';
    component.rows[0].quantity = 1;
    component.touch();
    tick(300);
    backend.expectOne(`${api}/CreditNotes/preview`).flush(preview(118000));

    const first = issue();
    const id = first.request.body.requestId;
    expect(id).toBeTruthy();
    first.flush('timeout', { status: 504, statusText: 'Gateway Timeout' });
    const retry = issue();
    expect(retry.request.body.requestId).toBe(id);
    retry.flush('timeout', { status: 504, statusText: 'Gateway Timeout' });

    open();
    component.reason = 'Another';
    component.rows[0].quantity = 1;
    component.touch();
    tick(300);
    backend.expectOne(`${api}/CreditNotes/preview`).flush(preview(118000));
    const next = issue();
    expect(next.request.body.requestId).not.toBe(id);
    next.flush('timeout', { status: 504, statusText: 'Gateway Timeout' });
  }));

  // Review N-FE-6 (13 Dec 2026): the invoice page kept its old "Left to pay" after a credit note, until it was reloaded by hand.
  it('tells the page around it once a credit note is issued, so it reloads its figures', fakeAsync(() => {
    const issued: any[] = [];
    component.issued.subscribe(n => issued.push(n));
    open();
    component.reason = 'Goodwill';
    component.rows[0].quantity = 1;
    component.touch();
    tick(300);
    backend.expectOne(`${api}/CreditNotes/preview`).flush(preview(118000));

    component.save();
    backend.expectOne(r => r.method === 'POST' && r.url === `${api}/CreditNotes`).flush({ note: { number: 'CN-1', total: 118000 } });
    backend.match(r => r.method === 'GET').forEach(r => r.flush([]));   // the panel's own list reloads too

    expect(issued.map(n => n.number)).toEqual(['CN-1']);
  }));

  it('says the credited amount is unknown when the list cannot be loaded, and offers no new credit note', () => {
    component.ngOnInit();
    backend.expectOne(r => r.url.startsWith(`${api}/CreditNotes`)).flush('down', { status: 500, statusText: 'Server Error' });
    expect(component.loadFailed).toBeTrue();
    expect(component.canIssue).toBeFalse();
  });
});
