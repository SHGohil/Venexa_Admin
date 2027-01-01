import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ImportReport } from 'src/app/shared/services/import.service';
import { ImportService } from 'src/app/shared/services/import.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { DataImportComponent, problemsCsv } from './data-import.component';

/**
 * Review A4 (13 Dec 2026): the limits of an import file were never shown, and a file over 5 MB got a generic error from the server.
 */
describe('DataImportComponent file limits', () => {
  let page: DataImportComponent;
  let api: jasmine.SpyObj<ImportService>;

  const choose = (file: File) => page.onFile({ files: [file], value: 'x' } as unknown as HTMLInputElement);

  beforeEach(() => {
    api = jasmine.createSpyObj<ImportService>('ImportService', ['columns', 'last', 'run', 'template', 'progress']);
    TestBed.configureTestingModule({
      declarations: [DataImportComponent],
      providers: [{ provide: ImportService, useValue: api }, { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) }],
    });
    TestBed.overrideTemplate(DataImportComponent, '');
    page = TestBed.createComponent(DataImportComponent).componentInstance;   // ngOnInit is not run
  });

  it('says on the page that the columns could not be loaded, and loads them again (UI-19)', () => {
    api.columns.and.returnValue(throwError(() => ({ status: 500 })));
    api.last.and.returnValue(of([]));
    page.ngOnInit();
    expect(page.columnsFailed).not.toBe('');

    api.columns.and.returnValue(of({ customers: [], ratecard: [], bookings: [] } as never));
    page.loadLists();
    expect(page.columnsFailed).toBe('');
    expect(page.columns['customers']).toEqual([]);
  });

  it('says the limits', () => {
    expect(page.limitsText).toBe('Up to 5,000 rows and 5 MB in one file.');
  });

  it('refuses a file over 5 MB before sending it, and says why', () => {
    choose(new File([new Uint8Array(DataImportComponent.MaxBytes + 1)], 'bookings.xlsx'));

    expect(page.file).toBeNull();
    expect(page.error).toContain('at most 5 MB');
    page.run(false);
    expect(api.run).not.toHaveBeenCalled();
  });

  it('says how far it is while it runs, and stops asking when it is done (IMP-01)', fakeAsync(() => {
    const answer = new Subject<ImportReport>();
    api.run.and.returnValue(answer);
    api.progress.and.returnValue(of({ done: 1200, total: 5000, saving: true }));
    choose(new File(['a'], 'big.csv'));
    page.run(true);
    tick(1000);
    expect(api.progress.calls.mostRecent().args[0]).toBe(api.run.calls.mostRecent().args[3]);   // the id of this press
    expect(page.progressText).toBe('Saved 1,200 of 5,000 rows');
    page.notesPg.page = 7;
    answer.next({ saved: false, errors: [], warnings: [], created: 0, skipped: 0 } as unknown as ImportReport);
    expect(page.progressText).toBe('');
    expect(page.notesPg.page).toBe(1);   // a new answer starts at its first note (IMP-13)
    tick(5000);
    expect(api.progress).toHaveBeenCalledTimes(1);
  }));

  it('explains a file the server refused as too large', () => {
    choose(new File(['Name,Phone\n'], 'bookings.csv'));
    api.run.and.returnValue(throwError(() => ({ status: 413 })));

    page.run(false);

    expect(page.error).toContain('too large');
  });

  // Review A6 (12 Dec 2026): a check still on its way when another file was chosen landed on the new file, which then showed as clean.
  it('does not apply an earlier file\'s check to a newly chosen file', () => {
    const answer = new Subject<ImportReport>();
    api.run.and.returnValue(answer);
    choose(new File(['a'], 'first.csv'));
    page.run(false);

    choose(new File(['b'], 'second.csv'));
    answer.next({ saved: false, errors: [], created: 0, skipped: 0 } as unknown as ImportReport);

    expect(page.report).toBeNull();
    expect(page.canImport).toBeFalse();
    expect(page.busy).toBeFalse();
  });
});

// Review, UI improvement 16 (14 Dec 2026): the problems as a file to fix the sheet beside.
describe('problemsCsv', () => {
  it('lists the problems then the notes, quoting a cell with a comma or quote', () => {
    const csv = problemsCsv({
      errors: [{ row: 3, column: 'Phone', message: 'Too short, check "12"' }],
      warnings: [{ row: 5, column: null, message: 'Already exists, skipped' }],
    });
    expect(csv.split('\r\n')).toEqual([
      'Row,Column,Problem,Kind',
      '3,Phone,"Too short, check ""12""",Problem',
      '5,,"Already exists, skipped",Note',
    ]);
  });
});
