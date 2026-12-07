import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import Swal from 'sweetalert2';
import { HasUnsavedChanges, unsavedChangesGuard, warnOnUnload } from './unsaved-changes.guard';

describe('unsavedChangesGuard (R-40 / G-24)', () => {
  const run = (component: HasUnsavedChanges) =>
    unsavedChangesGuard(component, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot);

  it('lets a page with nothing unsaved go without asking', () => {
    const fire = spyOn(Swal, 'fire');
    expect(run({ hasUnsavedChanges: () => false })).toBeTrue();
    expect(fire).not.toHaveBeenCalled();
  });

  /** Acts out SweetAlert: the answer first (preConfirm on Leave), the end of the closing animation (didClose) later. */
  const answers = (leave: boolean) => spyOn(Swal, 'fire').and.callFake(((o: any) => {
    if (leave) o.preConfirm?.();
    setTimeout(() => o.didClose?.(), 10);
    return Promise.resolve({ isConfirmed: leave });
  }) as any);

  it('asks first when there are unsaved changes, and stays when told to', async () => {
    answers(false);
    expect(await run({ hasUnsavedChanges: () => true })).toBeFalse();
  });

  it('leaves when the person chooses to', async () => {
    answers(true);
    expect(await run({ hasUnsavedChanges: () => true })).toBeTrue();
  });

  it('answers only once the pop-up has fully closed, not when its button is pressed', async () => {
    let closeNow!: () => void;
    spyOn(Swal, 'fire').and.callFake(((o: any) => { o.preConfirm(); closeNow = o.didClose; return Promise.resolve({ isConfirmed: true }); }) as any);
    let answered: boolean | null = null;
    (run({ hasUnsavedChanges: () => true }) as Promise<boolean>).then(v => (answered = v));
    await new Promise(r => setTimeout(r, 20));
    expect(answered).toBeNull();          // the closing animation has not ended
    closeNow();
    await Promise.resolve();
    expect(answered).toBeTrue();
  });

  it('makes the browser ask before unloading only when something is unsaved', () => {
    const clean = { preventDefault: jasmine.createSpy() } as unknown as BeforeUnloadEvent;
    warnOnUnload(clean, false);
    expect(clean.preventDefault).not.toHaveBeenCalled();
    const dirty = { preventDefault: jasmine.createSpy() } as unknown as BeforeUnloadEvent;
    warnOnUnload(dirty, true);
    expect(dirty.preventDefault).toHaveBeenCalled();
  });
});
