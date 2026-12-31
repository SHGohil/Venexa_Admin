import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { UserAccessService } from 'src/app/shared/services/user-access.service';
import { HandoverChoices, UsersService } from 'src/app/shared/services/users.service';
import { UsersComponent, handoverText } from './users.component';

// GAP-09: a hand-over now moves event tasks and run-of-show lines too, and the message says what it moved.
describe('handoverText', () => {
  it('names only what was moved, with the right word for one or many', () => {
    expect(handoverText({ bookings: 2, followUps: 1, tasks: 3, runOfShowLines: 0 }, 'Asha')).toBe('2 bookings, 1 follow-up and 3 tasks moved to Asha.');
    expect(handoverText({ bookings: 0, followUps: 0, tasks: 1, runOfShowLines: 2 }, 'Asha')).toBe('1 task and 2 run-of-show lines moved to Asha.');
    expect(handoverText({ bookings: 1, followUps: 0, tasks: 0, runOfShowLines: 0 }, 'Asha')).toBe('1 booking moved to Asha.');
  });

  it('says so when there was nothing open to move', () => {
    expect(handoverText({ bookings: 0, followUps: 0, tasks: 0, runOfShowLines: 0 }, 'Asha')).toBe('There was no open work to move to Asha.');
    expect(handoverText(null, 'them')).toBe('There was no open work to move to them.');
  });
});

// Review of the release branch (28 Dec 2026): only people who can see bookings were offered, so floor staff could not take over each other's jobs.
describe('UsersComponent hand-over window', () => {
  let page: UsersComponent;
  let answers: Subject<HandoverChoices>[];
  const names = () => page.handoverTargets.map(u => u.userName);

  beforeEach(() => {
    answers = [];
    const users = jasmine.createSpyObj<UsersService>('UsersService', ['handoverChoices']);
    users.handoverChoices.and.callFake(() => { const s = new Subject<HandoverChoices>(); answers.push(s); return s.asObservable(); });
    TestBed.configureTestingModule({
      declarations: [UsersComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: UsersService, useValue: users },
        { provide: UserAccessService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open']) },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(UsersComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(UsersComponent).componentInstance;   // ngOnInit is not run: nothing is loaded
    page.userdata = [{ userId: 1, userName: 'Asha' }, { userId: 2, userName: 'Floor one' }, { userId: 3, userName: 'Floor two' }];
  });

  it('offers the people the server names, and says what the work asks them to see', () => {
    page.openHandover(page.userdata[1], {});
    expect(page.handoverChoices).toBeNull();
    expect([names(), page.handoverNeeds]).toEqual([[], '']);
    answers[0].next({ people: [{ userId: 1, userName: 'Asha' }, { userId: 3, userName: 'Floor two' }], sees: ['Follow-ups', 'Day operations'] });
    expect(names()).toEqual(['Asha', 'Floor two']);
    expect(page.handoverNeeds).toBe('Only people who can see Follow-ups and Day operations are listed.');
  });

  it('says nothing about seeing when there is no open work, and shows nobody when the list cannot be loaded', () => {
    page.openHandover(page.userdata[1], {});
    answers[0].next({ people: [{ userId: 1, userName: 'Asha' }], sees: [] });
    expect([names(), page.handoverNeeds]).toEqual([['Asha'], '']);
    page.openHandover(page.userdata[1], {});
    answers[1].error(new Error('offline'));
    expect(page.handoverChoices).not.toBeNull();
    expect(names()).toEqual([]);
  });

  it('never shows one person the answer for another', () => {
    page.openHandover(page.userdata[1], {});
    page.openHandover(page.userdata[2], {});
    answers[1].next({ people: [{ userId: 2, userName: 'Floor one' }], sees: ['Day operations'] });
    answers[0].next({ people: [{ userId: 1, userName: 'Asha' }], sees: ['bookings'] });   // the first window's answer arrives last
    expect(names()).toEqual(['Floor one']);
  });
});

// LOGIN-04 (31 Dec 2026): a locked person was shown as plain Active, and only a new password let them back in.
describe('UsersComponent, someone locked out', () => {
  it('is locked until the time given, and Unlock asks the server and loads the list again', () => {
    const users = jasmine.createSpyObj<UsersService>('UsersService', ['unlock', 'getUsers']);
    users.unlock.and.returnValue(of({}));
    users.getUsers.and.returnValue(of([]));
    const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success']);
    TestBed.configureTestingModule({
      declarations: [UsersComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: UsersService, useValue: users },
        { provide: UserAccessService, useValue: {} },
        { provide: ToastService, useValue: toast },
        { provide: ModalService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(UsersComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(UsersComponent).componentInstance;
    const inMinutes = (n: number) => ({ userId: 7, userName: 'Asha', lockedUntil: new Date(Date.now() + n * 60_000).toISOString() });
    expect([inMinutes(5), inMinutes(-1), { lockedUntil: null }].map(u => page.isLocked(u))).toEqual([true, false, false]);

    page.unlock(inMinutes(5));
    expect(users.unlock).toHaveBeenCalledOnceWith(7);
    expect(users.getUsers).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledOnceWith('Unlocked', 'Asha can try to sign in again now.');
  });
});
