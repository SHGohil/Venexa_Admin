import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { MessageTemplate, MessagesService } from 'src/app/shared/services/messages.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { MessagesComponent } from './messages.component';

describe('MessagesComponent', () => {
  let api: jasmine.SpyObj<MessagesService>;
  let page: MessagesComponent;
  const message = (isEnabled: boolean) => ({ messageTemplateId: 3, key: 'booking_confirmed', name: 'Booking confirmed', body: 'Hello {name}', isEnabled }) as MessageTemplate;

  beforeEach(() => {
    api = jasmine.createSpyObj<MessagesService>('MessagesService', ['outbox', 'summary', 'templates', 'settings', 'switchTemplate', 'saveTemplate', 'saveSettings', 'test']);
    TestBed.configureTestingModule({
      providers: [
        { provide: MessagesService, useValue: api }, { provide: ModalService, useValue: jasmine.createSpyObj('ModalService', ['open', 'dismissAll']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error']) },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(MessagesComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(MessagesComponent).componentInstance;
  });

  // MSG-01 (1 Jan 2027): a quick double click showed Off while the message was on.
  it('saves a quick double click on a switch once, and shows what was saved', () => {
    const answer = new Subject<void>();
    api.switchTemplate.and.returnValue(answer);
    const row = message(false), second = new Event('click', { cancelable: true });

    page.toggleTemplate(row);
    page.holdSwitch(second, row);
    page.toggleTemplate(row);
    expect(second.defaultPrevented).withContext('the second click changes nothing on screen').toBeTrue();
    expect(api.switchTemplate.calls.allArgs()).withContext('only on or off is sent, never the wording').toEqual([[3, true]]);

    answer.next();
    expect(row.isEnabled).toBeTrue();
    const later = new Event('click', { cancelable: true });
    page.holdSwitch(later, row);
    expect(later.defaultPrevented).withContext('free again once it is saved').toBeFalse();
    api.switchTemplate.and.returnValue(of(undefined));
    page.toggleTemplate(row);
    expect(row.isEnabled).toBeFalse();
  });

  it('puts the switch back when it could not be saved, and frees it', () => {
    spyOn(Swal, 'fire');
    const answer = new Subject<void>(), row = message(false), box = { checked: true } as HTMLInputElement;
    api.switchTemplate.and.returnValue(answer);
    page.toggleTemplate(row, box);
    answer.error({ status: 400, error: 'This message cannot use {Name}.' });
    expect([box.checked, row.isEnabled, page.switching.size]).toEqual([false, false, 0]);
    expect(Swal.fire).toHaveBeenCalledWith(jasmine.objectContaining({ text: 'This message cannot use {Name}.' }));
  });

  // MSG-03 (1 Jan 2027): a changed owner's phone was lost without a question when another page was opened.
  it('has unsaved changes from the first change of a setting until it is saved', () => {
    spyOn(Swal, 'fire');
    expect(page.hasUnsavedChanges()).toBeFalse();
    page.settingsForm.controls.ownerPhone.setValue('9876512345');
    page.settingsForm.controls.ownerPhone.markAsDirty();
    expect(page.hasUnsavedChanges()).toBeTrue();
    const leaving = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    page.onBeforeUnload(leaving);
    expect(leaving.defaultPrevented).withContext('closing the browser tab asks too').toBeTrue();

    const test = new Subject<any>();
    api.test.and.returnValue(test);
    page.testPhone = '9876512345';
    page.sendTest();
    expect(page.hasUnsavedChanges()).withContext('while a test message goes out').toBeTrue();
    test.error({ status: 400, error: 'no' });

    const refused = new Subject<void>(), saved = new Subject<void>();
    api.saveSettings.and.returnValues(refused, saved);
    page.saveSettings();
    refused.error({ status: 400, error: 'That is not a valid phone number for the owner.' });
    expect(page.hasUnsavedChanges()).withContext('refused: still not saved').toBeTrue();
    page.saveSettings();
    saved.next();
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  // MSG-04 (1 Jan 2027): a failed load left an empty table, with no error and no "Try again".
  it('says that the wording could not be loaded, and Try again asks for everything that failed', () => {
    const fault = { status: 500 };
    api.outbox.and.returnValue(throwError(() => fault));
    api.summary.and.returnValue(of({ pending: 0, sent: 0, failed: 0, skipped: 0 }));
    api.templates.and.returnValue(throwError(() => fault));
    api.settings.and.returnValue(new Subject());
    page.ngOnInit();
    expect(page.templatesFailed).toContain('Something went wrong on the server.');
    expect(page.loadingTemplates).toBeFalse();
    expect(page.templateName('booking_confirmed')).withContext('no code on screen').toBe('Booking confirmed');

    api.outbox.and.returnValue(of({ items: [], total: 0 }));
    api.templates.and.returnValue(of([message(true)]));
    page.loadAgain();
    expect([page.loadFailed, page.templatesFailed, page.templates.length]).toEqual(['', '', 1]);
    expect(api.settings).withContext('what did not fail is left alone').toHaveBeenCalledTimes(1);
  });
});
