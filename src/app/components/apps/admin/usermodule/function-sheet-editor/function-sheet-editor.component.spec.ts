import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { FunctionSheetsService } from 'src/app/shared/services/function-sheets.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { FunctionSheetEditorComponent } from './function-sheet-editor.component';

// GAP-20 (23 Dec 2026): floor staff no longer see the guest's number, so a sheet issued without an on-the-day contact leaves them nobody
// to call. The person issuing it is reminded, and may still issue it: a late change must not wait for a contact.
describe('FunctionSheetEditorComponent, issuing', () => {
  let issue: jasmine.Spy;

  function open(contact: { onDayContactName?: string; onDayContactPhone?: string }, issuedVersion = 0) {
    const detail = { draft: { timings: [], menu: [], counts: [], ...contact }, issuedVersion } as any;
    issue = jasmine.createSpy('issue').and.returnValue(of({ ...detail, issuedVersion: issuedVersion + 1 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } } },
        { provide: FunctionSheetsService, useValue: { get: () => of(detail), dishes: () => of([]), issue } },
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
    expect(issue).toHaveBeenCalledOnceWith(5, 'More guests');
  });
});
