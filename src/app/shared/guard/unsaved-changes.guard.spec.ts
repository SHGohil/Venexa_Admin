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

  it('asks first when there are unsaved changes, and stays when told to', async () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: false }) as any);
    expect(await run({ hasUnsavedChanges: () => true })).toBeFalse();
  });

  it('leaves when the person chooses to', async () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true }) as any);
    expect(await run({ hasUnsavedChanges: () => true })).toBeTrue();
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
