import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PrivacyService, PrivacySettings } from 'src/app/shared/services/privacy.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { PrivacySettingsComponent } from './privacy-settings.component';

// UI-07 (23 Dec 2026): a notice typed here was lost by one click in the menu.
describe('PrivacySettingsComponent: unsaved changes', () => {
  const settings = { noticeText: 'We keep your details.', noticeShown: 'Standard wording', enquiryRetentionMonths: 24, bookedRetentionYears: 8, noticeVersion: 1 } as PrivacySettings;
  let api: jasmine.SpyObj<PrivacyService>;
  let page: PrivacySettingsComponent;

  beforeEach(() => {
    api = jasmine.createSpyObj<PrivacyService>('PrivacyService', ['settings', 'saveSettings', 'due']);
    api.settings.and.returnValue(of(settings));
    TestBed.configureTestingModule({
      providers: [{ provide: PrivacyService, useValue: api }, { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) }, { provide: PermissionService, useValue: { has: () => false } }],
    });
    TestBed.overrideComponent(PrivacySettingsComponent, { set: { template: '' } });
    page = TestBed.createComponent(PrivacySettingsComponent).componentInstance;
  });

  it('has none before the settings are there, once they are loaded, or when the notice is typed back as it was', () => {
    expect(page.hasUnsavedChanges()).toBeFalse();
    page.ngOnInit();
    expect(page.hasUnsavedChanges()).toBeFalse();
    page.noticeText = 'Another notice';
    expect(page.hasUnsavedChanges()).toBeTrue();
    page.noticeText = 'We keep your details. ';   // saved without the spaces around it
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  it('counts the two periods and the standard wording taken over', () => {
    page.ngOnInit();
    page.periods.patchValue({ years: 9 });
    expect(page.hasUnsavedChanges()).toBeTrue();
    page.periods.patchValue({ years: 8, months: 12 });
    expect(page.hasUnsavedChanges()).toBeTrue();
    page.periods.patchValue({ months: 24 });
    page.useDefault();
    expect(page.hasUnsavedChanges()).toBeTrue();
  });

  it('has none as soon as they are saved, and still has them when the save is refused', () => {
    page.ngOnInit();
    page.noticeText = 'Another notice';
    api.saveSettings.and.returnValue(throwError(() => ({ status: 400, error: 'No.' })));
    page.save();
    expect(page.hasUnsavedChanges()).toBeTrue();
    api.saveSettings.and.returnValue(of({} as never));
    api.settings.and.returnValue(new Subject<PrivacySettings>());   // the page has not been read again yet
    page.save();
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  it('marks both periods at once and sends nothing (PRIV-03)', () => {
    page.ngOnInit();
    page.periods.setValue({ months: null, years: 7 });
    page.save();
    expect([page.wrong(page.periods.controls.months), page.wrong(page.periods.controls.years)]).toEqual([true, true]);
    expect(api.saveSettings).not.toHaveBeenCalled();
    page.periods.setValue({ months: 12, years: 10 });
    api.saveSettings.and.returnValue(of({} as never));
    page.save();
    expect(api.saveSettings).toHaveBeenCalledOnceWith({ noticeText: 'We keep your details.', enquiryRetentionMonths: 12, bookedRetentionYears: 10 });
  });

  it('makes the browser ask before the tab is closed', () => {
    page.ngOnInit();
    page.noticeText = 'Another notice';
    const event = { preventDefault: jasmine.createSpy() } as unknown as BeforeUnloadEvent;
    page.onBeforeUnload(event);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
