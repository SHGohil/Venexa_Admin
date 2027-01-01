import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { lastFollowUpDay } from 'src/app/shared/utils/follow-up-day';
import { EventFollowupsComponent } from './event-followups.component';

// Review, UI improvement 7 (14 Dec 2026): on the booking page a follow-up was marked done, then the next one added separately.
describe('EventFollowupsComponent done and plan next', () => {
  it('marks it done and plans the next one in one save', () => {
    const followUps = jasmine.createSpyObj<FollowUpsService>('FollowUpsService', ['done', 'forEvent']);
    followUps.done.and.returnValue(of(undefined));
    followUps.forEvent.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: FollowUpsService, useValue: followUps },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) },
      ],
    });
    TestBed.overrideComponent(EventFollowupsComponent, { set: { template: '', styleUrls: [] } });
    const panel = TestBed.createComponent(EventFollowupsComponent).componentInstance;
    panel.eventId = 5;
    const row = { followUpId: 3, type: 'whatsapp' } as any;

    panel.startNext(row);
    expect(panel.nextForm.value.type).toBe('whatsapp');
    panel.saveDoneAndNext(row);
    expect(followUps.done).not.toHaveBeenCalled();   // no day yet

    // FU-01 (1 Jan 2027): a wrong year is refused beside the box, here and in the form that adds one
    panel.nextForm.patchValue({ dueDate: '2207-01-10', note: 'Send the menu' });
    panel.saveDoneAndNext(row);
    expect(followUps.done).not.toHaveBeenCalled();
    expect(panel.nextForm.controls.dueDate.errors).toEqual({ day: 'Choose a day within the next 2 years. Please check the year.' });
    panel.form.patchValue({ dueDate: '2207-01-10' });
    expect(panel.form.valid).toBeFalse();

    const day = lastFollowUpDay();
    panel.nextForm.patchValue({ dueDate: day });
    panel.saveDoneAndNext(row);
    expect(followUps.done).toHaveBeenCalledOnceWith(3, { nextDueDate: day, nextType: 'whatsapp', nextNote: 'Send the menu' });
    expect(panel.planning).toBeNull();
  });
});
