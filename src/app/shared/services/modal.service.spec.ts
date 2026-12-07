import { Subject } from 'rxjs';
import Swal from 'sweetalert2';
import { ModalRef } from './modal.service';

describe('ModalRef (R-40 / G-24)', () => {
  function attached(isDirty?: () => boolean) {
    const dialogRef = {
      close: jasmine.createSpy('close'), closed: new Subject<unknown>(), disableClose: false,
      backdropClick: new Subject<MouseEvent>(), keydownEvents: new Subject<KeyboardEvent>(),
    };
    const ref = new ModalRef();
    ref.attach(dialogRef as any, isDirty);
    return { ref, close: dialogRef.close, dialogRef };
  }

  it('a guard added later by the content stops the dialog closing itself, and Escape goes through it', () => {
    const fire = spyOn(Swal, 'fire').and.returnValue(new Promise(() => {}) as any);
    const { ref, close, dialogRef } = attached();
    expect(dialogRef.disableClose).toBeFalse();
    ref.guard(() => true);
    expect(dialogRef.disableClose).toBeTrue();
    dialogRef.keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fire).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('closes at once when nothing is unsaved', () => {
    const { ref, close } = attached(() => false);
    ref.dismiss();
    expect(close).toHaveBeenCalled();
  });

  it('asks before dismissing with unsaved changes, and keeps the window open on Stay', async () => {
    spyOn(Swal, 'fire').and.callFake((() => Promise.resolve({ isConfirmed: false })) as any);   // Stay answers at once
    const { ref, close } = attached(() => true);
    ref.dismiss();
    await Promise.resolve(); await Promise.resolve();
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('never asks twice for the same click, and closes only after the pop-up has gone', async () => {
    let options: any;
    spyOn(Swal, 'fire').and.callFake(((o: any) => { options = o; return new Promise(() => {}); }) as any);
    const { ref, close } = attached(() => true);
    ref.dismiss();
    ref.dismiss();
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    options.preConfirm();                  // Leave pressed: the pop-up is still closing
    await Promise.resolve(); await Promise.resolve();
    expect(close).not.toHaveBeenCalled();
    options.didClose();                    // now it has gone
    await Promise.resolve(); await Promise.resolve();
    expect(close).toHaveBeenCalled();
  });

  it('watchInputs: nothing changed closes at once; a change asks; markSaved makes it close at once again', () => {
    const fire = spyOn(Swal, 'fire').and.returnValue(new Promise(() => {}) as any);
    const { ref, close, dialogRef } = attached();
    ref.watchChanges();
    expect(dialogRef.disableClose).toBeTrue();
    ref.dismiss();
    expect(close).toHaveBeenCalledTimes(1);
    expect(fire).not.toHaveBeenCalled();

    const second = attached();
    second.ref.watchChanges();
    second.ref.noteChange();
    second.ref.dismiss();
    expect(fire).toHaveBeenCalledTimes(1);
    expect(second.close).not.toHaveBeenCalled();

    const third = attached();
    third.ref.watchChanges();
    third.ref.noteChange();
    third.ref.markSaved();
    third.ref.dismiss();
    expect(third.close).toHaveBeenCalled();
  });

  it('a close after saving never asks', () => {
    const fire = spyOn(Swal, 'fire');
    const { ref, close } = attached(() => true);
    ref.close('saved');
    expect(fire).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith('saved');
  });
});
