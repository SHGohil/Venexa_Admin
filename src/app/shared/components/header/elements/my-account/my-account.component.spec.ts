import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { SessionService } from 'src/app/shared/services/session.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { MyAccountComponent } from './my-account.component';

// Review 9b, week-one gaps (15 Dec 2026): two-step sign-in, set up by the person in My account.
describe('MyAccountComponent two-step sign-in', () => {
  let me: MyAccountComponent;
  let backend: HttpTestingController;
  const api = environment.backendAPIURL;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [MyAccountComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ModalService, useValue: jasmine.createSpyObj('ModalService', ['open']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success']) },
        { provide: SessionService, useValue: jasmine.createSpyObj('SessionService', ['signOut']) },
        { provide: PermissionService, useValue: { roleName: '' } }],
    });
    TestBed.overrideTemplate(MyAccountComponent, '');
    me = TestBed.createComponent(MyAccountComponent).componentInstance;
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sets up with the password, the scanned code and shows the recovery codes once', () => {
    me.openTwoFactor(null as any);
    backend.expectOne(`${api}/me/two-factor`).flush({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 });
    expect(me.tf?.enabled).toBeFalse();

    me.askPassword('setup');
    me.submitPassword();
    expect(me.tfWrong).withContext('nothing typed').toBeTrue();
    me.tfPassword = 'Secret#12345';
    me.submitPassword();
    const setup = backend.expectOne(`${api}/me/two-factor/setup`);
    expect(setup.request.body).toEqual({ currentPassword: 'Secret#12345' });
    setup.flush({ secret: 'ABCD EFGH', otpAuthUri: 'otpauth://totp/x', qrImage: 'data:image/png;base64,AAA' });
    expect(me.tfStep).toBe('scan');

    me.tfCode = '12';
    me.confirmCode();
    expect(me.tfWrong).withContext('2 digits, not 6').toBeTrue();
    me.tfCode = '123 456';
    me.confirmCode();
    const enable = backend.expectOne(`${api}/me/two-factor/enable`);
    expect(enable.request.body).toEqual({ code: '123456' });
    enable.flush({ codes: ['aaaaa-bbbbb', 'ccccc-ddddd'] });
    expect(me.tfStep).toBe('codes');
    expect(me.tfCodes.length).toBe(2);

    me.doneWithCodes();
    expect(me.tfCodes).toEqual([]);
    backend.expectOne(`${api}/me/two-factor`).flush({ enabled: true, enabledAt: '2026-12-15T09:00:00Z', recoveryCodesLeft: 10 });
    expect(me.tf?.enabled).toBeTrue();
  });

  it('switches off with the password and shows a wrong password in the API words', () => {
    me.openTwoFactor(null as any);
    backend.expectOne(`${api}/me/two-factor`).flush({ enabled: true, enabledAt: '2026-12-15T09:00:00Z', recoveryCodesLeft: 4 });
    me.askPassword('disable');
    me.tfPassword = 'nope';
    me.submitPassword();
    backend.expectOne(`${api}/me/two-factor/disable`).flush('Current password is incorrect.', { status: 400, statusText: 'Bad Request' });
    expect(me.tfStep).toBe('password');
    expect(me.tfError).toContain('incorrect');

    me.tfPassword = 'Secret#12345';
    me.submitPassword();
    backend.expectOne(`${api}/me/two-factor/disable`).flush(null, { status: 204, statusText: 'No Content' });
    expect(me.tfStep).toBe('status');
    backend.expectOne(`${api}/me/two-factor`).flush({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 });
  });
});
