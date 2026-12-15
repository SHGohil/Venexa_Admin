import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { LayoutService } from '../../services/layout.service';
import { ModalService } from '../../services/modal.service';
import { NavService } from '../../services/nav.service';
import { PermissionService } from '../../services/permission.service';
import { PrototypeSkinService } from '../../services/prototype-skin.service';
import { HeaderComponent } from './header.component';

/** Review GL-13 (12 Dec 2026): no version or build number anywhere, so a fault could not be matched to the build that had it. */
describe('HeaderComponent versions in Help', () => {
  let header: HeaderComponent;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [HeaderComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: LayoutService, useValue: {} }, { provide: NavService, useValue: {} },
        { provide: ModalService, useValue: jasmine.createSpyObj('ModalService', ['open']) },
        { provide: PrototypeSkinService, useValue: { active: () => true } },
        { provide: PermissionService, useValue: { has: () => false } }],
    });
    TestBed.overrideTemplate(HeaderComponent, '');
    header = TestBed.createComponent(HeaderComponent).componentInstance;
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('shows the release, the app build and the server build', () => {
    header.ngOnInit();
    backend.expectOne(`${environment.backendAPIURL}/me/administrators`).flush([]);
    backend.expectOne('assets/build.json').flush({ version: '1.0.0', commit: 'abc1234' });
    backend.expectOne(`${environment.backendAPIURL}/me/version`).flush({ version: '1.0.0+def5678' });

    expect(header.versionText).toBe('Version 1.0.0 · app abc1234 · server def5678');
  });

  it('shows what it has when one of them cannot be read', () => {
    header.ngOnInit();
    backend.expectOne(`${environment.backendAPIURL}/me/administrators`).flush('no', { status: 500, statusText: 'Error' });
    backend.expectOne('assets/build.json').flush('missing', { status: 404, statusText: 'Not Found' });
    backend.expectOne(`${environment.backendAPIURL}/me/version`).flush({ version: '1.0.0+def5678' });

    expect(header.versionText).toBe('server def5678');
    expect(header.administrators).toEqual([]);
  });

  // Review 9b, week-one gaps (15 Dec 2026): with no support contact set, Help named nobody.
  it('names the venue administrators to ask when no support contact is set', () => {
    header.ngOnInit();
    backend.expectOne('assets/build.json').flush({});
    backend.expectOne(`${environment.backendAPIURL}/me/version`).flush({ version: '1.0.0' });
    backend.expectOne(`${environment.backendAPIURL}/me/administrators`).flush([{ name: 'Asha', email: 'asha@venue.in' }, { name: null, email: null }]);
    expect(header.administrators).toEqual([{ name: 'Asha', email: 'asha@venue.in' }]);
  });
});
