import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import Swal from 'sweetalert2';
import { ModalService } from './modal.service';

// Ctrl+K (the quick finder) closes every dialog; it used to throw away a half-filled form without asking.
describe('ModalService.dismissAllAsking', () => {
  let modals: ModalService;
  let closeAll: jasmine.Spy;
  let refs: { closed: Subject<unknown> }[];

  beforeEach(() => {
    refs = [];
    closeAll = jasmine.createSpy('closeAll');
    const dialog = {
      closeAll,
      open: () => {
        const ref = {
          id: `d${refs.length}`, close: jasmine.createSpy('close'), closed: new Subject<unknown>(), disableClose: false,
          backdropClick: new Subject<MouseEvent>(), keydownEvents: new Subject<KeyboardEvent>(),
        };
        refs.push(ref);
        return ref;
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: Dialog, useValue: dialog }] });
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
});
