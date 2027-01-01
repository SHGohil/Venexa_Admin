import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SetupService } from 'src/app/shared/services/setup.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { SetupChecklistComponent } from './setup-checklist.component';

// Review, UI improvement 14 (14 Dec 2026): the checklist opens the exact tab, ticks a step done on return, and a switch applies at once.
describe('SetupChecklistComponent', () => {
  let api: jasmine.SpyObj<SetupService>;
  const step = (key: string, done: boolean) => ({ key, title: key, why: '', link: '/settings/x', required: true, done, detail: null });

  function create(): SetupChecklistComponent {
    TestBed.configureTestingModule({
      providers: [{ provide: SetupService, useValue: api }, { provide: PermissionService, useValue: jasmine.createSpyObj('PermissionService', ['load']) }],
    });
    TestBed.overrideComponent(SetupChecklistComponent, { set: { template: '', styleUrls: [] } });
    const c = TestBed.createComponent(SetupChecklistComponent).componentInstance;
    c.ngOnInit();
    return c;
  }

  beforeEach(() => {
    sessionStorage.clear();
    api = jasmine.createSpyObj<SetupService>('SetupService', ['checklist', 'modules', 'switchModule']);
    api.modules.and.returnValue(of([{ key: 'assistant', name: 'Assistant', description: '', on: true }]));
  });
  afterEach(() => sessionStorage.clear());

  it('splits a link into the screen and its tab', () => {
    api.checklist.and.returnValue(of({ requiredDone: 0, requiredTotal: 0, steps: [] }));
    const c = create();
    expect(c.pathOf('/settings/master-data?tab=venues')).toBe('/settings/master-data');
    expect(c.queryOf('/settings/master-data?tab=venues')).toEqual({ tab: 'venues' });
    expect(c.queryOf('/settings/privacy')).toBeNull();
  });

  it('marks the steps done since the checklist was last on screen', () => {
    sessionStorage.setItem('vx.setup.done', JSON.stringify(['business']));
    api.checklist.and.returnValue(of({ requiredDone: 2, requiredTotal: 3, steps: [step('business', true), step('privacy', true), step('team', false)] }));
    const c = create();
    expect([...c.justDone]).toEqual(['privacy']);
    expect(JSON.parse(sessionStorage.getItem('vx.setup.done')!)).toEqual(['business', 'privacy']);
  });

  it('saves a switch when it is flipped, and puts it back when that fails', () => {
    api.checklist.and.returnValue(of({ requiredDone: 0, requiredTotal: 0, steps: [] }));
    const part = (key: string, name: string, on: boolean) => ({ key, name, description: '', on });
    api.modules.and.returnValue(of([part('assistant', 'Assistant', true), part('vendors', 'Vendors and costs', true)]));
    api.switchModule.and.returnValue(of([part('assistant', 'Assistant', false), part('vendors', 'Vendors and costs', false)]));
    const c = create();
    c.toggleModule(c.modules[0], false);
    expect(api.switchModule).toHaveBeenCalledOnceWith('assistant', false);
    expect(c.modules.map(m => m.on)).withContext('the colleague\'s switch shows too (SETUP-01)').toEqual([false, false]);
    expect(c.changedMeanwhile).toBe('Changed by someone else meanwhile: Vendors and costs is off.');
    expect(c.savedModule).toBe('assistant');

    api.switchModule.and.returnValue(throwError(() => ({ status: 500 })));
    c.toggleModule(c.modules[0], true);
    expect(c.modules[0].on).toBeFalse();
    expect(c.moduleError).toBeTruthy();
    expect(c.changedMeanwhile).toBe('');
  });
});
