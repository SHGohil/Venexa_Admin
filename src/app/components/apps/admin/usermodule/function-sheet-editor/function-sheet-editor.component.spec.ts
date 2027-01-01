import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { FunctionSheetsService } from 'src/app/shared/services/function-sheets.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { FunctionSheetEditorComponent } from './function-sheet-editor.component';

// GAP-20 (23 Dec 2026): floor staff no longer see the guest's number, so a sheet issued without an on-the-day contact leaves them nobody
// to call. The person issuing it is reminded, and may still issue it: a late change must not wait for a contact.
describe('FunctionSheetEditorComponent, issuing', () => {
  let issue: jasmine.Spy;
  let save: jasmine.Spy;

  function open(contact: { onDayContactName?: string; onDayContactPhone?: string; menu?: any[]; counts?: any[] }, issuedVersion = 0) {
    const detail = { draft: { timings: [], menu: [], counts: [], ...contact }, issuedVersion, draftVersion: 'd1', booking: { guestCount: 100 } } as any;
    save = jasmine.createSpy('save').and.returnValue(of({ ...detail, draftVersion: 'd2' }));
    issue = jasmine.createSpy('issue').and.returnValue(of({ ...detail, issuedVersion: issuedVersion + 1 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } } },
        { provide: FunctionSheetsService, useValue: { get: () => of(detail), dishes: () => of([]), issue, save } },
        { provide: ToastService, useValue: { success: () => {} } },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(FunctionSheetEditorComponent, { set: { template: '', styleUrls: [] } });
    const fixture = TestBed.createComponent(FunctionSheetEditorComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  /** Presses Issue and reads the box as it is shown. */
  function boxText(component: FunctionSheetEditorComponent): string {
    component.issue();
    return Swal.getHtmlContainer()?.textContent ?? '';
  }

  afterEach(() => Swal.close());

  it('reminds when no on-the-day contact is filled in', () => {
    expect(boxText(open({}))).toContain('No on-the-day contact is filled in. Floor staff will have no number to call.');
  });

  it('reminds when the contact has no phone number, or no name', () => {
    expect(boxText(open({ onDayContactName: 'Hall manager', onDayContactPhone: '  ' }))).toContain('has no phone number');
    TestBed.resetTestingModule();
    expect(boxText(open({ onDayContactPhone: '9811100000' }))).toContain('has no name');
  });

  it('says nothing about it when the contact is complete', () => {
    const text = boxText(open({ onDayContactName: 'Hall manager', onDayContactPhone: '9811100000' }));
    expect(text).toContain('The team is told');
    expect(text).not.toContain('contact');
  });

  it('still issues the sheet, and a later version still asks what changed', async () => {
    const component = open({}, 1);
    expect(boxText(component)).toContain('Say what changed since the last version');
    expect(Swal.getHtmlContainer()?.textContent).toContain('No on-the-day contact');
    Swal.getInput()!.value = 'More guests';
    Swal.clickConfirm();
    await new Promise(done => setTimeout(done, 50));
    expect(issue).toHaveBeenCalledOnceWith(5, 'More guests', 'd1');
  });

  // The bug list of Function sheets (1 Jan 2027).
  it('marks the dish of a row with only a note, and sends nothing (FS-04)', () => {
    const page = open({});
    const row = page.menuRow();
    page.add(page.menu, row);
    page.save();   // a row left empty is no mistake
    expect(save).toHaveBeenCalledTimes(1);
    const noted = page.menuRow();
    page.add(page.menu, noted);
    noted.controls['notes'].setValue('Sugar free for 20 guests');
    page.save();
    expect(save).toHaveBeenCalledTimes(1);
    expect(page.wrong(noted.controls['item'])).toBeTrue();
    noted.controls['item'].setValue('Gulab jamun');
    expect(page.wrong(noted.controls['item'])).toBeFalse();
  });

  it('a change in a row already there counts as a change, so Issue saves it first', () => {
    const page = open({ menu: [{ section: 'Main', item: 'Paneer', notes: null }] });
    expect(page.hasUnsavedChanges()).toBeFalse();
    page.menu.at(0).controls['item'].setValue('Dal');
    expect(page.hasUnsavedChanges()).toBeTrue();
    page.issue();
    expect(save.calls.mostRecent().args[1].menu[0].item).toBe('Dal');
  });

  it('compares each meal with the booking, not all meals together (FS-05)', () => {
    const page = open({ counts: [{ meal: 'Lunch', foodType: 'Veg', guests: 100 }, { meal: 'Dinner', foodType: 'Veg', guests: 60 }, { meal: 'dinner ', foodType: 'Jain', guests: 40 }] });
    expect(page.meals).toEqual([{ name: 'Lunch', guests: 100, warning: '' }, { name: 'Dinner', guests: 100, warning: '' }]);
    page.counts.at(2).controls['guests'].setValue(20);
    expect(page.meals[1].warning).toBe('Dinner: the counts add up to 80; the booking says 100.');
  });

  it('a sheet a colleague saved meanwhile: Stay here keeps what was typed, Load the latest takes theirs (FS-06)', async () => {
    const page = open({});
    page.form.controls.decorNotes.setValue('Marigolds');
    save.and.returnValue(throwError(() => ({ status: 409, error: 'Someone else changed the sheet.' })));
    page.save();
    expect(save.calls.mostRecent().args[2]).toBe('d1');
    expect(Swal.getTitle()?.textContent).toBe('Changed by someone else');
    Swal.clickCancel();
    await new Promise(done => setTimeout(done, 50));
    expect(page.form.value.decorNotes).toBe('Marigolds');
    page.save();
    Swal.clickConfirm();
    await new Promise(done => setTimeout(done, 50));
    expect(page.form.value.decorNotes).toBe('');
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  it('refuses a contact phone that is no number, on Save and on Issue (FS-08)', () => {
    const page = open({ onDayContactName: 'Ravi', onDayContactPhone: 'abc' });
    const asked = spyOn(Swal, 'fire');
    page.issue();
    page.save();
    expect(asked).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    page.form.controls.onDayContactPhone.setValue('+91 98111-00000');
    page.save();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
