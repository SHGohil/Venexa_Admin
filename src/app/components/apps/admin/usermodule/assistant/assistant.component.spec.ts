import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AssistService } from 'src/app/shared/services/assist.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { localDay } from 'src/app/shared/utils/local-day';
import { AssistantComponent } from './assistant.component';

// The Assistant bugs of the bug list (AST-01 to AST-05, 1 Jan 2027).
describe('AssistantComponent', () => {
  let page: AssistantComponent;
  let api: jasmine.SpyObj<AssistService>;
  let billing: jasmine.SpyObj<BillingService>;
  let followUps: jasmine.SpyObj<FollowUpsService>;
  let host: HTMLElement;

  const line = (name: string, quantity: number | null) => ({ rateItemId: 1, name, unit: 'event', unitPrice: 1000, gstRate: 18, sacCode: null, quantity, note: null });
  const step = (action: string, dueDate = localDay()) => ({ action, type: 'call', inDays: 0, dueDate, made: false, busy: false });

  function open(id: string | null = null): void {
    api = jasmine.createSpyObj<AssistService>('AssistService', ['status', 'attention', 'find', 'decide']);
    api.status.and.returnValue(of({ enabled: true, ready: true, provider: 'x', model: 'x' }));
    api.attention.and.returnValue(of([]));
    api.find.and.returnValue(of([]));
    api.decide.and.returnValue(of(undefined));
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['createQuote']);
    billing.createQuote.and.returnValue(of({ number: 'QT/1' } as any));
    followUps = jasmine.createSpyObj<FollowUpsService>('FollowUpsService', ['create']);
    followUps.create.and.returnValue(of({ followUpId: 1 }));
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: AssistService, useValue: api },
        { provide: BillingService, useValue: billing },
        { provide: FollowUpsService, useValue: followUps },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
      ],
    });
    TestBed.overrideComponent(AssistantComponent, { set: { template: '<section class="as-panel"><h2 tabindex="-1">Booking</h2></section>', styleUrls: [] } });
    const fixture = TestBed.createComponent(AssistantComponent);
    page = fixture.componentInstance;
    host = fixture.nativeElement;
  }

  it('makes no quote while a quantity is 0, empty or less than 0 (AST-01)', fakeAsync(() => {
    open();
    page.selected = { eventsId: 7, guestName: 'A' };
    for (const wrong of [0, null, -2]) {
      page.quote = { suggestionId: 1, lines: [line('Hall', 2), line('Stage', wrong)] as any, reasoning: null };
      page.makeQuote();
      tick();
      expect(billing.createQuote).not.toHaveBeenCalled();
      expect(page.quote.lines.map(l => page.badQuantity(l))).toEqual([false, true]);
    }
    page.removeLine(1);
    page.makeQuote();
    expect(billing.createQuote.calls.mostRecent().args[0].lines!.map(l => l.quantity)).toEqual([2]);
  }));

  it('says when no booking matches, or the search did not work (AST-02)', fakeAsync(() => {
    open();
    expect(page.noMatch).toBeFalse();
    page.onTerm('zzzz');
    expect(page.noMatch).toBeFalse();   // not answered yet
    tick(300);
    expect(page.noMatch).toBeTrue();
    expect(page.searchFailed).toBe('');
    api.find.and.returnValue(throwError(() => new Error('x')));
    page.onTerm('yyyy');
    tick(300);
    expect(page.searchFailed).not.toBe('');
    page.onTerm('');
    tick(300);
    expect(page.noMatch).toBeFalse();
  }));

  it('drops a search on its way when a booking is chosen, and can search the same words again', fakeAsync(() => {
    open();
    const late = new Subject<any[]>();
    api.find.and.returnValue(late);
    page.onTerm('Asha');
    tick(300);
    page.choose({ eventsId: 7, guestName: 'A' });
    tick(300);
    late.next([{ eventsId: 8 }]);
    expect(page.choices).toEqual([]);
    page.onTerm('Asha');
    tick(300);
    expect(api.find).toHaveBeenCalledTimes(2);
  }));

  it('asks for the due date at the step, without sending it (AST-03)', fakeAsync(() => {
    open();
    page.selected = { eventsId: 7, guestName: 'A' };
    page.steps = [step('Call', ''), step('Visit', '2020-01-01')] as any;
    page.makeFollowUp(page.steps[0]);
    tick();
    expect(page.steps[0].dateError).toBe('Choose a due date.');
    page.makeFollowUp(page.steps[1]);
    tick();
    expect(page.steps[1].dateError).toBe('Choose today or a later day.');
    expect(followUps.create).not.toHaveBeenCalled();
    expect(page.error).toBeNull();
  }));

  it('takes an old error away when the next follow-up is added (AST-04)', fakeAsync(() => {
    open();
    page.selected = { eventsId: 7, guestName: 'A' };
    page.steps = [step('Call', ''), step('Visit')] as any;
    page.makeFollowUp(page.steps[0]);
    tick();
    page.error = 'Something refused earlier';
    page.makeFollowUp(page.steps[1]);
    expect(page.steps[1].made).toBeTrue();
    expect(page.steps[0].dateError).toBeUndefined();
    expect(page.error).toBeNull();
    expect(followUps.create.calls.mostRecent().args[1]).toBeTrue();   // the page shows a refusal, not the pop-up as well
  }));

  it('brings the panel into view when a booking is chosen (AST-05)', fakeAsync(() => {
    open();
    const scrolled = spyOn(HTMLElement.prototype, 'scrollIntoView');
    page.choose({ eventsId: 7, guestName: 'A' });
    tick(300);
    expect(scrolled.calls.mostRecent().object).toBe(host.querySelector('.as-panel'));
  }));

  it('brings it into view again when the list above it arrives, for a booking opened by its address (AST-05)', fakeAsync(() => {
    open('7');
    const list = new Subject<any[]>();
    api.attention.and.returnValue(list);
    const scrolled = spyOn(HTMLElement.prototype, 'scrollIntoView');
    tick(300);   // also starts the page
    expect(scrolled).toHaveBeenCalledTimes(1);
    list.next([]);
    tick();
    expect(scrolled).toHaveBeenCalledTimes(2);
    page.loadAttention();   // Try again, later: the page stays where the person is
    list.next([]);
    tick();
    expect(scrolled).toHaveBeenCalledTimes(2);
  }));
});

describe('AssistantComponent, a next step as a follow-up', () => {
  // FU-01 (1 Jan 2027): a wrong year in the step's day box was saved without a word.
  it('is not sent for a day more than two years ahead', () => {
    const followUps = jasmine.createSpyObj<FollowUpsService>('FollowUpsService', ['create']);
    followUps.create.and.returnValue(of({ followUpId: 1 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistService, useValue: {} }, { provide: BillingService, useValue: {} },
        { provide: FollowUpsService, useValue: followUps },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(AssistantComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(AssistantComponent).componentInstance;
    page.selected = { eventsId: 5, guestName: 'Ravi' };
    const step = { type: 'call', action: 'Ask about the menu', inDays: 1, dueDate: '2207-01-05', made: false, busy: false } as any;

    page.makeFollowUp(step);
    expect(followUps.create).not.toHaveBeenCalled();
    step.dueDate = localDay();
    page.makeFollowUp(step);
    expect(followUps.create).toHaveBeenCalledTimes(1);
    expect(step.made).toBeTrue();
  });
});
