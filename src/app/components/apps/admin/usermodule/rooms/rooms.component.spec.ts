import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { RoomRow, RoomsService } from 'src/app/shared/services/rooms.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { RoomsComponent } from './rooms.component';

// ROOM-01 to ROOM-03 (1 Jan 2027): every refusal was called a double sale, and stayed after the wrong tick was gone.
describe('editing a room', () => {
  const east: RoomRow = { venueId: 2, name: 'East', isActive: true, bufferBefore: 0, bufferAfter: 0, partIds: [] };
  const fine = { ok: true, problems: [], problemCount: 0, older: [], olderCount: 0 };
  let toasts: string[];
  const setUp = (answer: () => any, conflicts: string[] = []) => {
    toasts = [];
    TestBed.configureTestingModule({
      declarations: [RoomsComponent],
      providers: [
        { provide: RoomsService, useValue: { get: () => of({ venues: [east], slotsInOrder: [] }), save: answer, conflicts: () => of(conflicts) } },
        { provide: ModalService, useValue: { open: () => {}, dismissAll: () => {} } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => toasts.push('success'), warning: () => toasts.push('warning') } },
      ],
    }).overrideTemplate(RoomsComponent, '');
    const c = TestBed.createComponent(RoomsComponent).componentInstance;
    c.open(east, null);
    return c;
  };

  it('says a refusal without clashes alone, until something changes', () => {
    const c = setUp(() => throwError(() => ({ status: 400, error: 'That would make the venues made of each other.' })));
    c.togglePart(1);
    c.run(false);
    expect(c.refused).toContain('made of each other');
    expect(c.problemCount).toBe(0);
    c.togglePart(1);
    expect(c.refused).toBe('');
  });

  it('lists the clashes the change makes, the older ones apart, and clears both on a change', () => {
    const c = setUp(() => throwError(() => ({ status: 409, error: { ok: false, problems: ['a'], problemCount: 1, older: ['b'], olderCount: 1 } })));
    c.run(false);
    expect([c.problems, c.older, c.refused] as unknown[]).toEqual([['a'], ['b'], '']);
    c.changed();
    expect([c.problems, c.older]).toEqual([[], []]);
  });

  it('saves over an older clash with a warning and the list', () => {
    const c = setUp(() => of({ ...fine, older: ['b'], olderCount: 1 }), ['b']);
    c.run(false);
    expect(toasts).toEqual(['warning']);
    expect(c.conflicts).toEqual(['b']);
  });

  it('does not say that new choices fit because the earlier ones did', () => {
    const answer = new Subject<any>();
    const c = setUp(() => answer);
    c.run(true);
    c.togglePart(1);
    answer.next(fine);
    expect(c.checked).toBeFalse();
    expect(c.saving).toBeFalse();
  });
});
