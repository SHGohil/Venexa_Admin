import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { AssistService } from 'src/app/shared/services/assist.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { localDay } from 'src/app/shared/utils/local-day';
import { AssistantComponent } from './assistant.component';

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
