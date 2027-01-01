import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { CancellationBand, CancellationsService } from 'src/app/shared/services/cancellations.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { CancellationSettingsComponent } from './cancellation-settings.component';

// POL-01 to POL-04 (1 Jan 2027)
describe('the cancellation policy', () => {
  let saved: CancellationBand[][];
  const setUp = (answer: Observable<CancellationBand[]> = of([{ daysBefore: 90, chargePercent: 10 }, { daysBefore: 30, chargePercent: 50 }, { daysBefore: 0, chargePercent: 100 }])) => {
    saved = [];
    TestBed.configureTestingModule({
      declarations: [CancellationSettingsComponent],
      providers: [
        { provide: CancellationsService, useValue: { policy: () => answer, savePolicy: (b: CancellationBand[]) => { saved.push(b); return of(undefined); } } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    }).overrideTemplate(CancellationSettingsComponent, '');
    const c = TestBed.createComponent(CancellationSettingsComponent).componentInstance;
    c.ngOnInit();
    return c;
  };
  const box = (c: CancellationSettingsComponent, i: number, name: string) => c.steps.at(i).get(name)!;

  it('marks every wrong box at once and sends nothing', () => {
    const c = setUp();
    box(c, 0, 'daysBefore').setValue(-5);
    box(c, 1, 'chargePercent').setValue(150);
    box(c, 2, 'daysBefore').setValue(null);
    c.save();
    expect(saved).toEqual([]);
    expect([box(c, 0, 'daysBefore'), box(c, 1, 'chargePercent'), box(c, 2, 'daysBefore')].every(b => c.wrong(b))).toBeTrue();
    expect([c.daysError(c.steps.at(0)), c.daysError(c.steps.at(2))]).toEqual(['A whole number from 0 to 730.', 'Enter the number of days.']);
  });

  it('marks the lower of two steps with the same days, until one is changed', () => {
    const c = setUp();
    box(c, 0, 'daysBefore').setValue(30);
    expect([box(c, 0, 'daysBefore').valid, c.daysError(c.steps.at(1))]).toEqual([true, 'Another step has this number of days.']);
    box(c, 0, 'daysBefore').setValue(60);
    expect(c.form.valid).toBeTrue();
  });

  it('leaves a step with a wrong number out of the customer text', () => {
    const c = setUp();
    box(c, 0, 'daysBefore').setValue(-5);
    box(c, 1, 'chargePercent').setValue(150);
    expect(c.summary).toEqual(['0 days or more before: 100% kept']);
  });

  it('asks before a later step keeps less than an earlier one', async () => {
    const c = setUp();
    const ask = spyOn(Swal, 'fire').and.returnValues(Promise.resolve({ isConfirmed: false }) as any, Promise.resolve({ isConfirmed: true }) as any);
    box(c, 0, 'chargePercent').setValue(80);
    c.save();
    await Promise.resolve();
    expect(saved).toEqual([]);
    expect((ask.calls.mostRecent().args[0] as any).text).toContain('90 days before: 80% kept, but 30 days before: 50% kept.');
    c.save();
    await Promise.resolve();
    expect(saved[0].map(b => b.chargePercent)).toEqual([80, 50, 100]);
    expect(c.hasUnsavedChanges()).toBeFalse();
  });

  it('saves the usual policy, or none, without a question', () => {
    const ask = spyOn(Swal, 'fire');
    const c = setUp();
    c.save();
    while (c.steps.length) { c.remove(0); }
    expect(c.hasUnsavedChanges()).toBeTrue();
    c.save();
    expect(saved.map(b => b.length)).toEqual([3, 0]);
    expect(ask).not.toHaveBeenCalled();
  });

  it('says the true reason when it could not be loaded', () => {
    expect(setUp(throwError(() => ({ status: 0 }))).failed).toContain('did not respond');
  });
});
