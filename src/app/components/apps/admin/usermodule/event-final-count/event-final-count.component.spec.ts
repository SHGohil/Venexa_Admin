import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from 'src/environments/environment';
import { FinalCountState } from 'src/app/shared/services/final-counts.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { EventFinalCountComponent, mayRecordFinalCount } from './event-final-count.component';

describe('EventFinalCountComponent', () => {
  const api = environment.backendAPIURL;
  let component: EventFinalCountComponent;
  let backend: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;

  const state: FinalCountState = {
    eventsId: 12, eventDate: '2026-12-08', quoteId: 3, quoteNumber: 'QT/2026-27/0003', quoteInvoiceNumber: 'INV/2026-27/0007',
    lines: [
      { quoteLineId: 31, description: 'Veg plate, Gold', unit: 'plate', perGuest: true, guaranteed: 500, quotedRate: 1200, gstRate: 5, served: null, extra: null, billedRate: null },
      { quoteLineId: 32, description: 'Hall rent', unit: 'event', perGuest: false, guaranteed: 1, quotedRate: 100000, gstRate: 18, served: null, extra: null, billedRate: null },
    ],
    recorded: null, blocker: null,
  };

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);
    TestBed.configureTestingModule({
      imports: [EventFinalCountComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ToastService, useValue: toast }],
    });
    component = TestBed.createComponent(EventFinalCountComponent).componentInstance;
    component.eventId = 12;
    component.canRecord = true;
    component.state = state;
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('starts each per-guest line at its guarantee and asks for the other lines only when wanted', () => {
    component.open();
    expect(component.rows!.map(r => r.served)).toEqual([500, null]);
    expect(component.visible(component.rows!).map(r => r.line.quoteLineId)).toEqual([31]);
    component.showAll = true;
    expect(component.visible(component.rows!).length).toBe(2);
  });

  it('shows the extra and the shortfall, and values the extra at the price given', () => {
    component.open();
    const plates = component.rows![0];
    plates.served = 560;
    expect(component.extra(plates)).toBe(60);
    expect(component.extraValue).toBe(72000);
    plates.rate = 1300;
    expect(component.extraValue).toBe(78000);
    plates.served = 450;
    expect(component.extra(plates)).toBe(0);
    expect(component.short(plates)).toBe(50);
    expect(component.extraValue).toBe(0);
  });

  it('sends only the per-guest lines, with a price only where something was served over, and tells the page', () => {
    const emitted: void[] = [];
    component.counted.subscribe(() => emitted.push(undefined));
    component.open();
    component.rows![0].served = 520;
    component.save();

    const req = backend.expectOne(`${api}/FinalCounts`);
    expect(req.request.body.lines).toEqual([{ quoteLineId: 31, served: 520, rate: 1200 }]);
    expect(req.request.body.requestId).toBeTruthy();
    req.flush({ ...state, recorded: { finalCountId: 1, recordedAt: '2026-12-09T10:00:00Z', notes: null, extraInvoiceId: 40, extraInvoiceNumber: 'INV/2026-27/0008', extraInvoiceStatus: 'Issued', shortfall: 0, extraUnits: 20 }, blocker: 'To count again, cancel the extra invoice INV/2026-27/0008 first.' });

    expect(component.rows).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Final count saved. Extra invoice INV/2026-27/0008 issued.');
    expect(emitted.length).toBe(1);
  });

  // Review UI-2 (10 Dec 2026): a recount sent only the per-guest lines, and the API replaces the whole count, so lines counted last
  // time (extra DJ hours) were dropped and the venue under-billed.
  it('shows and sends again the other lines counted last time when counting again', () => {
    component.state = { ...state, lines: [
      { ...state.lines[0], served: 520, extra: 20, billedRate: 1200 },
      { ...state.lines[1], served: 2, extra: 1, billedRate: 100000 },
    ] };
    component.open();
    expect(component.showAll).toBeTrue();
    expect(component.visible(component.rows!).length).toBe(2);
    component.showAll = false;   // even if folded away again, the saved line goes with the recount
    component.save();
    const req = backend.expectOne(`${api}/FinalCounts`);
    expect(req.request.body.lines.map((l: { quoteLineId: number }) => l.quoteLineId)).toEqual([31, 32]);
    req.flush(state);
  });

  it('keeps the form open with the API message when the count is refused', () => {
    component.open();
    component.save();
    backend.expectOne(`${api}/FinalCounts`).flush('The final count is recorded on or after the event day.', { status: 409, statusText: 'Conflict' });
    expect(component.rows).not.toBeNull();
    expect(component.error).toBe('The final count is recorded on or after the event day.');
    expect(component.saving).toBeFalse();
    expect(component.hasUnsavedChanges()).toBeFalse();   // nothing was changed in it
  });

  // UI-07: a count typed in was lost without a question.
  it('is unsaved only while a number, a price or the note differs from what the form opened with', () => {
    expect(component.hasUnsavedChanges()).toBeFalse();
    component.open();
    expect(component.hasUnsavedChanges()).toBeFalse();
    component.rows![0].served = 520;
    expect(component.hasUnsavedChanges()).toBeTrue();
    component.rows![0].served = 500;
    expect(component.hasUnsavedChanges()).toBeFalse();
    component.notes = 'Ten children';
    expect(component.hasUnsavedChanges()).toBeTrue();
    component.save();
    backend.expectOne(`${api}/FinalCounts`).flush(state);
    expect(component.hasUnsavedChanges()).toBeFalse();
  });

  it('closes at once when nothing was typed, and asks first when something was', async () => {
    const ask = spyOn(Swal, 'fire');
    component.open();
    expect(await component.close()).toBeTrue();
    expect(ask).not.toHaveBeenCalled();
    expect(component.rows).toBeNull();

    component.open();
    component.rows![0].served = 520;
    ask.and.resolveTo({ isConfirmed: false } as any);
    expect(await component.close()).toBeFalse();
    expect(component.rows![0].served).toBe(520);
    ask.and.callFake(((o: any) => { o.preConfirm(); o.didClose(); return Promise.resolve({ isConfirmed: true }); }) as any);
    expect(await component.close()).toBeTrue();
    expect(component.rows).toBeNull();
  });
});

// Review CON-7 (10 Dec 2026): the Record button was shown for invoices.issue alone; the API also needs quotes.view.
describe('mayRecordFinalCount', () => {
  const role = (...keys: string[]) => (p: string) => keys.includes(p);
  it('needs both invoices.issue and quotes.view', () => {
    expect(mayRecordFinalCount(role('invoices.issue', 'quotes.view'))).toBeTrue();
    expect(mayRecordFinalCount(role('invoices.issue'))).toBeFalse();
    expect(mayRecordFinalCount(role('quotes.view'))).toBeFalse();
  });
});
