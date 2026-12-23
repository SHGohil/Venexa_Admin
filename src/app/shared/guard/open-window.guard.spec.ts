import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ModalService } from '../services/modal.service';
import { openWindowGuard } from './open-window.guard';

// UI-07 (23 Dec 2026): the browser's Back closed a half-filled window without a question.
describe('openWindowGuard', () => {
  let state: Record<string, unknown> | undefined;
  let modal: jasmine.SpyObj<ModalService>;
  const run = () => TestBed.runInInjectionContext(() => openWindowGuard());

  beforeEach(() => {
    state = undefined;
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['hasUnsavedChanges', 'dismissAllAsking']);
    TestBed.configureTestingModule({ providers: [{ provide: ModalService, useValue: modal }, { provide: Router, useValue: { currentNavigation: () => ({ extras: { state } }) } }] });
  });

  it('lets the page change when no window holds unsaved changes, and closes nothing itself', () => {
    modal.hasUnsavedChanges.and.returnValue(false);
    expect(run()).toBeTrue();
    expect(modal.dismissAllAsking).not.toHaveBeenCalled();
  });

  it('asks when one does, and answers what the person chose', async () => {
    modal.hasUnsavedChanges.and.returnValue(true);
    modal.dismissAllAsking.and.resolveTo(false);
    expect(await run()).toBeFalse();
    modal.dismissAllAsking.and.resolveTo(true);
    expect(await run()).toBeTrue();
  });

  it('does not ask when the session ended: the sign-in page says what was not saved (UI-16)', () => {
    modal.hasUnsavedChanges.and.returnValue(true);
    state = { sessionEnded: 'Your session has ended. Please sign in again.' };
    expect(run()).toBeTrue();
    expect(modal.dismissAllAsking).not.toHaveBeenCalled();
  });
});
