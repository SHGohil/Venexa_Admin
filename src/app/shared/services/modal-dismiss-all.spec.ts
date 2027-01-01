import { Dialog } from '@angular/cdk/dialog';
import { Location } from '@angular/common';
import { SpyLocation } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import Swal from 'sweetalert2';
import { ModalService } from './modal.service';

// Ctrl+K (the quick finder) closes every dialog; it used to throw away a half-filled form without asking.
describe('ModalService.dismissAllAsking', () => {
  let modals: ModalService;
  let closeAll: jasmine.Spy;
  let allClosed: Subject<void>;
  let refs: { closed: Subject<unknown> }[];

  beforeEach(() => {
    refs = [];
    closeAll = jasmine.createSpy('closeAll');
    allClosed = new Subject<void>();
    const dialog = {
      closeAll, afterAllClosed: allClosed,
      open: () => {
        const ref = {
          id: `d${refs.length}`, close: jasmine.createSpy('close'), closed: new Subject<unknown>(), disableClose: false,
          backdropClick: new Subject<MouseEvent>(), keydownEvents: new Subject<KeyboardEvent>(),
        };
        refs.push(ref);
        return ref;
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: Dialog, useValue: dialog }, { provide: Location, useClass: SpyLocation }] });
    modals = TestBed.inject(ModalService);
  });

  const tick = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

  it('closes at once when no open dialog holds unsaved changes', async () => {
    const fire = spyOn(Swal, 'fire');
    modals.open({} as any, { isDirty: () => false });
    expect(await modals.dismissAllAsking()).toBeTrue();
    expect(fire).not.toHaveBeenCalled();
    expect(closeAll).toHaveBeenCalled();
  });

  it('asks first when one does, and leaves everything open on Stay', async () => {
    spyOn(Swal, 'fire').and.callFake((() => Promise.resolve({ isConfirmed: false })) as any);
    modals.open({} as any, { isDirty: () => false });
    modals.open({} as any, { isDirty: () => true });
    expect(await modals.dismissAllAsking()).toBeFalse();
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    expect(closeAll).not.toHaveBeenCalled();
  });

  it('closes them once Leave is pressed and the pop-up has gone', async () => {
    let options: any;
    spyOn(Swal, 'fire').and.callFake(((o: any) => { options = o; return new Promise(() => {}); }) as any);
    modals.open({} as any, { isDirty: () => true });
    let answer: boolean | undefined;
    void modals.dismissAllAsking().then(a => (answer = a));
    await tick();
    options.preConfirm();
    options.didClose();
    await tick();
    expect(answer).toBeTrue();
    expect(closeAll).toHaveBeenCalled();
  });

  it('forgets a dialog once it has closed', async () => {
    const fire = spyOn(Swal, 'fire');
    modals.open({} as any, { isDirty: () => true });
    refs[0].closed.next(undefined);
    expect(await modals.dismissAllAsking()).toBeTrue();
    expect(fire).not.toHaveBeenCalled();
  });

  // 1 Jan 2027: after Issue invoice the whole app stayed hidden from screen readers.
  it('leaves nothing for a fading question to hide again once every window is closed', () => {
    const page = document.body.appendChild(document.createElement('div'));
    page.setAttribute('data-previous-aria-hidden', 'true');
    allClosed.next();
    expect(page.hasAttribute('data-previous-aria-hidden')).toBeFalse();
    page.remove();
  });
});

// UI-07 (23 Dec 2026): Back, a typed address and closing the tab lost a half-filled form without a question.
describe('ModalService: leaving by the browser', () => {
  let modals: ModalService;
  let dialog: { closeAll: jasmine.Spy; afterAllClosed: Subject<void>; open: jasmine.Spy };
  let dirty: boolean;
  let unload: (event: Event) => void;

  beforeEach(() => {
    dirty = true;
    const listens = spyOn(window, 'addEventListener');
    const ref = () => ({ id: 'd', close: () => undefined, closed: new Subject<unknown>(), disableClose: false, backdropClick: new Subject<MouseEvent>(), keydownEvents: new Subject<KeyboardEvent>() });
    dialog = { closeAll: jasmine.createSpy('closeAll'), afterAllClosed: new Subject<void>(), open: jasmine.createSpy('open').and.callFake(ref) };
    TestBed.configureTestingModule({ providers: [{ provide: Dialog, useValue: dialog }, { provide: Location, useClass: SpyLocation }] });
    modals = TestBed.inject(ModalService);
    modals.open({} as any, { isDirty: () => dirty });
    unload = listens.calls.allArgs().find(([name]) => name === 'beforeunload')![1] as (event: Event) => void;
  });

  const goBack = () => (TestBed.inject(Location) as SpyLocation).simulateUrlPop('/elsewhere');
  const closeTab = () => {
    // called, not dispatched: Karma takes a real beforeunload for a test that reloaded the page
    const event = new Event('beforeunload', { cancelable: true });
    unload(event);
    return event.defaultPrevented;
  };

  it('keeps a window with unsaved changes open on Back, for openWindowGuard to ask, and closes one without at once', () => {
    expect(dialog.open.calls.mostRecent().args[1].closeOnNavigation).toBeFalse();   // the dialog library would close it before anything could ask
    goBack();
    expect(dialog.closeAll).not.toHaveBeenCalled();
    dirty = false;
    goBack();
    expect(dialog.closeAll).toHaveBeenCalledTimes(1);
  });

  it('makes the browser ask before the tab closes only while something is unsaved', () => {
    expect(closeTab()).toBeTrue();
    dirty = false;
    expect(closeTab()).toBeFalse();
  });
});
