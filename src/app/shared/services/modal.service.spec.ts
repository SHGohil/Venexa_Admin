import { Subject } from 'rxjs';
import Swal from 'sweetalert2';
import { ModalRef } from './modal.service';

describe('ModalRef (R-40 / G-24)', () => {
  function attached(isDirty?: () => boolean) {
    const dialogRef = { close: jasmine.createSpy('close'), closed: new Subject<unknown>() };
    const ref = new ModalRef();
    ref.attach(dialogRef as any, isDirty);
    return { ref, close: dialogRef.close };
  }

  it('closes at once when nothing is unsaved', () => {
    const { ref, close } = attached(() => false);
    ref.dismiss();
    expect(close).toHaveBeenCalled();
  });

  it('asks before dismissing with unsaved changes, and keeps the window open on Stay', async () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: false }) as any);
    const { ref, close } = attached(() => true);
    ref.dismiss();
    await Promise.resolve(); await Promise.resolve();
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('never asks twice for the same click, and closes on Leave', async () => {
    let answer!: (v: any) => void;
    spyOn(Swal, 'fire').and.returnValue(new Promise(r => (answer = r)) as any);
    const { ref, close } = attached(() => true);
    ref.dismiss();
    ref.dismiss();
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    answer({ isConfirmed: true });
    await Promise.resolve(); await Promise.resolve();
    expect(close).toHaveBeenCalled();
  });

  it('a close after saving never asks', () => {
    const fire = spyOn(Swal, 'fire');
    const { ref, close } = attached(() => true);
    ref.close('saved');
    expect(fire).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith('saved');
  });
});
