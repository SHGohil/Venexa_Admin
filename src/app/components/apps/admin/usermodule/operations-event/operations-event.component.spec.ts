import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OperationsService, OpsPack } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { StatusWordPipe } from 'src/app/shared/utils/booking-status';
import { OperationsEventComponent } from './operations-event.component';

// GAP-08: only people who can open Day Operations are offered. A line given to someone else before that still says whose it is.
describe('OperationsEventComponent (who can be given work)', () => {
  const pack = {
    event: { eventsId: 5, guestName: 'Asha', eventDate: '2027-01-10', eventEndDate: '2027-01-10', venues: [], slots: [] },
    runOfShow: [
      { day: '2027-01-10', startTime: '18:00', endTime: null, title: 'Welcome', notes: null, ownerUserId: 2, ownerName: 'Seller' },
      { day: '2027-01-10', startTime: '19:00', endTime: null, title: 'Dinner', notes: null, ownerUserId: 1, ownerName: 'Ops lead' },
    ],
    tasks: [], staff: [{ userId: 2, name: 'Seller', roleLabel: 'Host', shiftStart: null, shiftEnd: null, notes: null }], layout: null,
  } as unknown as OpsPack;

  async function render() {
    TestBed.configureTestingModule({
      imports: [FormsModule, StatusWordPipe],
      declarations: [OperationsEventComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: OperationsService, useValue: { people: () => of([{ userId: 1, name: 'Ops lead' }]), pack: () => of(pack), staffClashes: () => of([]) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '5' })) } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(OperationsEventComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const selects = (el: HTMLElement, label: string) => Array.from(el.querySelectorAll<HTMLSelectElement>(`select[aria-label^="${label}"]`));
  const offered = (select: HTMLSelectElement) => Array.from(select.options).map(o => o.textContent?.trim());

  it('shows whose a run-of-show line is when they can no longer be given work, and offers them on no other line', async () => {
    const [sellers, leads] = selects((await render()).nativeElement, 'Who looks after line');

    expect(sellers.selectedOptions[0].textContent?.trim()).toBe('Seller (no longer available)');
    expect(leads.selectedOptions[0].textContent?.trim()).toBe('Ops lead');
    expect(offered(leads)).toEqual(['Nobody in particular', 'Ops lead']);
  });

  // UI-19 (24 Dec 2026): a page that could not be read again after a save had no way back but refreshing the browser page.
  it('Try again after a save brings the page back, without calling the saved list unsaved', async () => {
    const page = (await render()).componentInstance;
    const api = TestBed.inject(OperationsService);
    page.run[0].title = 'Welcome drinks';
    expect(page.hasUnsavedChanges()).toBeTrue();
    api.saveRunOfShow = () => of(undefined) as never;
    api.pack = () => throwError(() => ({ status: 500 }));
    page.saveRun();
    expect(page.failed).not.toBe('');

    api.pack = () => of({ ...pack, runOfShow: [{ ...pack.runOfShow[0], title: 'Welcome drinks' }, pack.runOfShow[1]] });
    page.retry();
    expect(page.failed).toBe('');
    expect(page.loading).toBeFalse();
    expect(page.run[0].title).toBe('Welcome drinks');
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  it('does the same on the roster, where anyone else can be typed in', async () => {
    const fixture = await render();
    fixture.componentInstance.tab = 'staff';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const [person] = selects(fixture.nativeElement, 'Person');

    expect(person.selectedOptions[0].textContent?.trim()).toBe('Seller (no longer available)');
    expect(offered(person)).toEqual(['Someone not listed (type the name)', 'Seller (no longer available)', 'Ops lead']);
  });
});
