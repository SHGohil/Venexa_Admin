import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { BillingService, QuotePreview } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PricingService } from 'src/app/shared/services/pricing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { QuotesComponent } from './quotes.component';

// G-12: the quote editor's rules that matter for money. The totals always come from the server (Phase 08.1 I2): an answer for
// lines that have changed since is thrown away, a failed answer shows no totals at all, and a sent quote shows its saved figures.
describe('QuotesComponent (quote editor)', () => {
  let component: QuotesComponent;
  let answers: Subject<QuotePreview>[];
  let billing: jasmine.SpyObj<BillingService>;

  const preview = (total: number): QuotePreview => ({
    intraState: true, placeOfSupplyState: '36',
    lines: [{ taxable: total / 1.18, cgst: total * 0.09 / 1.18, sgst: total * 0.09 / 1.18, igst: 0 } as any],
    totals: { subtotal: total / 1.18, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total } as any,
  } as QuotePreview);

  beforeEach(() => {
    answers = [];
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['previewQuote', 'quote', 'updateQuote', 'issueInvoice']);
    billing.previewQuote.and.callFake(() => { const s = new Subject<QuotePreview>(); answers.push(s); return s.asObservable(); });
    TestBed.configureTestingModule({
      providers: [
        { provide: BillingService, useValue: billing },
        { provide: PricingService, useValue: {} },
        { provide: ModalService, useValue: jasmine.createSpyObj('ModalService', { open: {} }) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(QuotesComponent, { set: { template: '', styleUrls: [] } });
    component = TestBed.createComponent(QuotesComponent).componentInstance;   // ngOnInit is not run: nothing is loaded
    component.quote = { quoteId: 1, eventsId: 2, status: 'Draft', validUntil: '2026-12-31', lines: [] } as any;
    component.lines = [{ description: 'Hall rent', sacCode: '', unit: 'event', quantity: 1, unitPrice: 100000, discountPercent: 0, gstRate: 18 }];
  });

  it('shows the totals of the latest lines only, never an older answer that arrives late', () => {
    component.refreshPreview();                 // for 1 x 1,00,000
    component.lines[0].quantity = 2;
    component.refreshPreview();                 // for 2 x 1,00,000
    answers[1].next(preview(236000));
    answers[0].next(preview(118000));           // the older answer arrives last
    expect(component.previewState).toBe('ok');
    expect(component.totals!.total).toBe(236000);
  });

  it('shows no totals when the server could not work them out', () => {
    billing.previewQuote.and.returnValue(throwError(() => ({ error: 'GST number is not valid' })));
    component.refreshPreview();
    expect(component.previewState).toBe('failed');
    expect(component.totals).toBeNull();
    expect(component.lineTotal(0)).toBeNull();
    expect(component.previewError).toBe('GST number is not valid');
  });

  it('does not ask the server while a line is incomplete', () => {
    component.lines[0].description = '  ';
    component.refreshPreview();
    expect(component.previewState).toBe('incomplete');
    expect(billing.previewQuote).not.toHaveBeenCalled();
  });

  it('a sent quote shows its saved figures, not a working-out', () => {
    component.quote = { ...component.quote!, status: 'Sent', subtotal: 100000, cgst: 9000, sgst: 9000, igst: 0, roundOff: 0, total: 118000, intraState: true } as any;
    expect(component.editable).toBeFalse();
    expect(component.totals!.total).toBe(118000);
  });

  it('counts a changed line as unsaved (G-24), and nothing else', () => {
    (component as any).editSnap = (component as any).editKey();
    expect(component.editorDirty).toBeFalse();
    component.lines[0].unitPrice = 90000;
    expect(component.editorDirty).toBeTrue();
  });

  // UI-08: Back or a reload opened the first tab with an empty search.
  describe('the list in the address', () => {
    let navigate: jasmine.Spy;
    let page: ComponentFixture<QuotesComponent>;
    const address = (query: Record<string, string>) => {   // the page reads its address as it opens
      (TestBed.inject(ActivatedRoute).snapshot as any).queryParamMap = convertToParamMap(query);
      page = TestBed.createComponent(QuotesComponent);
      component = page.componentInstance;
    };
    const params = () => navigate.calls.mostRecent().args[1].queryParams;

    beforeEach(() => {
      navigate = TestBed.inject(Router).navigate as jasmine.Spy;
      for (const load of ['business', 'states', 'rateItems', 'staleDrafts']) { (billing as any)[load] = () => new Subject(); }
      (TestBed.inject(PricingService) as any).packages = () => new Subject();
      billing.quotes = jasmine.createSpy('quotes').and.returnValue(new Subject());
      address({});
    });

    it('loads the tab, search and page the address names', () => {
      address({ tab: 'Sent', q: 'Ravi', page: '3' });
      component.ngOnInit();
      expect(billing.quotes).toHaveBeenCalledOnceWith('Sent', 'Ravi', 3, component.pageSize);
      expect(navigate).not.toHaveBeenCalled();   // it says so already
    });

    it('opens on All, page 1, when the address makes no sense, and writes a clean one', () => {
      address({ tab: 'Nonsense', page: '-2' });
      component.ngOnInit();
      expect(billing.quotes).toHaveBeenCalledOnceWith('', '', 1, component.pageSize);
      expect(params()).toEqual({ tab: null, q: null, page: null, open: null });
    });

    it('drops the quote a link opened, so a reload does not open it again', () => {
      address({ open: '7' });
      billing.quote.and.returnValue(new Subject());
      component.ngOnInit();
      expect(billing.quote).toHaveBeenCalledOnceWith(7, true);
      expect(params()).toEqual({ tab: null, q: null, page: null, open: null });
    });

    // Review of the release branch (28 Dec 2026): "Re-price", then another page, and the answer brought the person back to Quotes.
    it('does not bring the person back when an answer arrives after they left', () => {
      const repriced = new Subject<any>();
      (billing as any).repriceQuote = () => repriced;
      component.setStatus('Draft');
      component.reprice(1);
      component.status = 'Sent';   // whatever would be written now
      navigate.calls.reset();
      page.destroy();
      repriced.next({ quoteId: 1, number: 'QT-1', lines: [] });
      expect(navigate).not.toHaveBeenCalled();
    });

    it('writes a chosen tab without moving the page', () => {
      component.setStatus('Accepted');
      expect(params()).toEqual({ tab: 'Accepted', q: null, page: null, open: null });
      expect(navigate.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ replaceUrl: true, scroll: 'manual' }));
    });

    it('goes to the last page when the page it names is no longer there', () => {
      const pages = [new Subject<any>(), new Subject<any>()];
      (billing.quotes as jasmine.Spy).and.returnValues(...pages);
      component.pageSize = 25;
      component.load(9);
      pages[0].next({ items: [], total: 30 });
      expect((billing.quotes as jasmine.Spy).calls.mostRecent().args).toEqual(['', '', 2, 25]);
      pages[1].next({ items: [{ quoteId: 1 }], total: 30 });
      expect([component.page, component.rows.length, component.loading]).toEqual([2, 1, false]);
    });
  });

  // Review 08 Dec 2026: a double click opened two editors on one quote, and a failed save replaced the app-wide error dialog
  // (with the reference for support) by a vaguer one of its own.
  it('opens one editor for a double click on a quote, and another click once it has opened', () => {
    const modal = TestBed.inject(ModalService) as jasmine.SpyObj<ModalService>;
    const loaded = new Subject<any>();
    billing.quote.and.returnValue(loaded.asObservable());
    const row = { quoteId: 7 } as any;

    component.open(row, {});
    component.open(row, {});
    expect(billing.quote).toHaveBeenCalledTimes(1);

    loaded.next({ quoteId: 7, eventsId: 2, status: 'Draft', validUntil: '2026-12-31T00:00:00', placeOfSupplyState: '36', lines: [] });
    loaded.complete();
    expect(modal.open).toHaveBeenCalledTimes(1);

    billing.quote.and.returnValue(new Subject<any>().asObservable());
    component.open(row, {});
    expect(billing.quote).toHaveBeenCalledTimes(2);
  });

  // Review N-UI-5 (13 Dec 2026): a custom line had no HSN/SAC code or unit, so the invoice printed without them and the e-invoice was refused.
  it('sends the HSN/SAC code and unit typed on a custom line', () => {
    billing.updateQuote.and.returnValue(throwError(() => ({ status: 500 })));
    component.form.patchValue({ validUntil: '2026-12-31' });
    component.addCustomLine();
    Object.assign(component.lines[1], { description: 'Valet parking', sacCode: ' 998599 ', unit: 'car', unitPrice: 500 });
    Object.assign(component.lines[0], { unit: '  ' });

    component.save();

    const sent = billing.updateQuote.calls.mostRecent().args[1] as any;
    expect(sent.lines[1]).toEqual(jasmine.objectContaining({ sacCode: '998599', unit: 'car' }));
    expect(sent.lines[0]).toEqual(jasmine.objectContaining({ sacCode: null, unit: 'event' }));   // blank: no code, the usual unit
  });

  // INV-01 (1 Jan 2027): the due date was never asked, so Due stayed empty on every invoice.
  describe('issuing the invoice', () => {
    const ask = async (value: string) => {
      const fire = spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: true, value } as any);
      billing.issueInvoice.and.returnValue(new Subject<any>().asObservable());
      component.issueInvoice();
      await Promise.resolve();
      return fire.calls.mostRecent().args[0] as any;
    };

    it('asks for the due date and sends it', async () => {
      const question = await ask('2027-01-31');
      expect(question.input).toBe('date');
      expect(question.inputLabel).toContain('Due date');
      expect(billing.issueInvoice).toHaveBeenCalledOnceWith(1, '2027-01-31');
    });

    it('takes no due date, and refuses a past day or a mistyped year', async () => {
      const { inputValidator } = await ask('');
      expect(billing.issueInvoice).toHaveBeenCalledOnceWith(1, '');
      expect(inputValidator('')).toBeNull();
      expect(inputValidator('2020-01-01')).toBe('Choose today or a later day.');
      expect(inputValidator('2207-01-01')).toContain('check the year');
    });
  });

  it('leaves a failed save to the app-wide error dialog and is ready to try again', () => {
    const fire = spyOn(Swal, 'fire');
    billing.updateQuote.and.returnValue(throwError(() => ({ status: 500, error: { title: 'An unexpected error occurred.' } })));
    component.form.patchValue({ validUntil: '2026-12-31' });

    component.save();

    expect(billing.updateQuote).toHaveBeenCalled();
    expect(fire).not.toHaveBeenCalled();
    expect(component.working).toBeFalse();
  });
});
