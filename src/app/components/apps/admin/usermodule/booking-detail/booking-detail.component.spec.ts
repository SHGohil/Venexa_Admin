import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { BillingService } from 'src/app/shared/services/billing.service';
import { BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { CalenderService } from 'src/app/shared/services/calender.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BookingDetailComponent } from './booking-detail.component';

// Review, UI improvement 1 (14 Dec 2026): a quote could only be started or found from Quotes, by searching for the enquiry again.
describe('BookingDetailComponent quotes', () => {
  let page: BookingDetailComponent;
  let billing: jasmine.SpyObj<BillingService>;
  let router: jasmine.SpyObj<Router>;
  const row = (quoteId: number, status: string) => ({ quoteId, status, number: `Q-${quoteId}`, version: 1, total: 100 } as any);

  beforeEach(() => {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['createQuote', 'quotesForEvent', 'invoicesForEvent']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        { provide: BillingService, useValue: billing },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })) } },
        { provide: PermissionService, useValue: { has: (p: string) => p !== 'payments.view' && p !== 'invoices.view' } },
        { provide: CalenderService, useValue: {} }, { provide: PaymentsService, useValue: {} },
        { provide: BookingHistoryService, useValue: {} }, { provide: ModalService, useValue: {} },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) },
      ],
    });
    TestBed.overrideComponent(BookingDetailComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(BookingDetailComponent).componentInstance;   // ngOnInit not run
    page.id = 7;
    page.event = { eventStatusId: 0 };
  });

  it('opens the newest quote still in play, and offers a new one only once the quotes are known', () => {
    expect(page.canCreateQuote).toBeFalse();   // still loading
    page.quotes = [row(9, 'Rejected'), row(8, 'Sent'), row(5, 'Draft')];
    expect(page.liveQuote?.quoteId).toBe(8);
    page.quotes = [row(9, 'Superseded'), row(4, 'Expired')];
    expect(page.liveQuote).toBeNull();
    expect(page.canCreateQuote).toBeTrue();
    page.event = { eventStatusId: 3 };   // lost or cancelled: no new quote
    expect(page.canCreateQuote).toBeFalse();
  });

  it('creates an empty draft for the booking and opens it in the quote editor', () => {
    billing.createQuote.and.returnValue(of({ quoteId: 12, number: 'Q-12' } as any));
    page.createQuote();
    expect(billing.createQuote).toHaveBeenCalledOnceWith({ eventsId: 7, lines: [] });
    expect(router.navigate).toHaveBeenCalledWith(['/quotes'], { queryParams: { open: 12 } });
  });

  // UI-07: the final count typed on this page was lost without a question, also when the booking was edited and saved.
  it('has unsaved changes while a final count is typed, and does not open the edit window before that is settled', async () => {
    const open = jasmine.createSpy('open');
    (page as any).modal = { open };
    expect(page.hasUnsavedChanges()).toBeFalse();
    let left = false;
    (page as any).finalCount = { hasUnsavedChanges: () => !left, close: () => Promise.resolve(left) };
    expect(page.hasUnsavedChanges()).toBeTrue();
    await page.edit({} as any);
    expect(open).not.toHaveBeenCalled();
    left = true;
    await page.edit({} as any);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
