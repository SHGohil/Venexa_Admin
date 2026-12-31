import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { LoginComponent } from './login.component';
import { LoginService } from '../../shared/services/login.service';
import { PermissionService } from '../../shared/services/permission.service';
import { SessionService } from '../../shared/services/session.service';
import { PrototypeSkinService } from '../../shared/services/prototype-skin.service';
import { isWrong } from '../../shared/validators/related-fields';

// Review 9b, week-one gaps (15 Dec 2026): someone whose password an administrator set chooses their own straight after signing in.
describe('LoginComponent: choosing your own password', () => {
  let login: jasmine.SpyObj<LoginService>;
  let router: jasmine.SpyObj<Router>;
  let component: LoginComponent;
  let permissions: { load: jasmine.Spy; clear: jasmine.Spy; homePath: () => string; userId: number | null; loadError: unknown };
  let session: { signOut: jasmine.Spy; isLeaving: boolean };

  beforeEach(() => {
    localStorage.removeItem('user');
    permissions = { load: jasmine.createSpy('load').and.resolveTo(), clear: jasmine.createSpy('clear'), homePath: () => '/dashboard', userId: 7, loadError: null };
    session = { signOut: jasmine.createSpy('signOut').and.resolveTo(true), isLeaving: false };
    login = jasmine.createSpyObj<LoginService>('LoginService', ['adminLogin', 'chooseOwnPassword', 'twoFactor', 'requestResetCode', 'resetWithCode']);
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl', 'currentNavigation', 'lastSuccessfulNavigation']);
    router.navigateByUrl.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: LoginService, useValue: login },
        { provide: Router, useValue: router },
        { provide: PermissionService, useValue: permissions },
        { provide: SessionService, useValue: session },
        { provide: PrototypeSkinService, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(LoginComponent, { set: { template: '', styleUrls: [], imports: [] } });
    component = TestBed.createComponent(LoginComponent).componentInstance;
    component.loginForm.setValue({ email: 'asha', password: 'Typed#ByAdmin1' });
  });

  afterEach(() => localStorage.removeItem('user'));

  it('says that the session ended when it was opened for that reason (UI-16), and nothing otherwise', () => {
    expect(component.notice).toBeNull();
    const arrival = (state?: object) => ({ extras: { state } }) as unknown as ReturnType<Router['currentNavigation']>;
    const opened = () => TestBed.createComponent(LoginComponent).componentInstance;
    router.currentNavigation.and.returnValue(arrival({ sessionEnded: 'Your session has ended. Please sign in again.' }));
    expect(opened().notice).toBe('Your session has ended. Please sign in again.');
    expect(opened().noticeIsError).toBeFalse();

    // a deliberate sign-out later: the earlier reason is not said again
    router.lastSuccessfulNavigation.and.returnValue(router.currentNavigation());
    router.currentNavigation.and.returnValue(arrival());
    expect(opened().notice).toBeNull();
    // the app opened with an ended session: the page is drawn after the navigation
    router.currentNavigation.and.returnValue(null);
    expect(opened().notice).toBe('Your session has ended. Please sign in again.');
  });

  // UI-15 (23 Dec 2026): a server fault and the limit on tries were answered with "Wrong username or password."
  it('blames the username or password only when they can be wrong', () => {
    const says = (status: number, error: unknown = null) => LoginComponent.signInRefusal(new HttpErrorResponse({ status, error }));
    expect(says(400)).toBe('Wrong username or password.');
    expect(says(400, 'User did not registered')).toBe('Wrong username or password.');
    expect(says(400, 'This account is switched off. Ask your administrator.')).toBe('This account is switched off. Ask your administrator.');
    expect(says(0)).toContain('Check your connection');
    expect(says(429)).toContain('wait a minute');
    for (const status of [403, 404, 500, 502]) { expect(says(status)).withContext(String(status)).toContain('Something went wrong on the server'); }
    expect(says(502, '<html><title>502 Bad Gateway</title></html>')).toContain('Something went wrong on the server');
  });

  // UI-37 (24 Dec 2026): the button is not switched off while the server answers (that loses the cursor), so a second press is refused here.
  it('signs in once however often the button is pressed', () => {
    login.adminLogin.and.returnValue(new Subject());
    component.login();
    component.login();
    expect(login.adminLogin).toHaveBeenCalledTimes(1);

    component.busy = false;
    login.requestResetCode.and.returnValue(new Subject());
    component.resetLogin = 'asha';
    component.requestCode();
    component.requestCode();
    expect(login.requestResetCode).toHaveBeenCalledTimes(1);
  });

  it('stops on the choose card without saving the session, then signs in with the chosen password', async () => {
    login.adminLogin.and.returnValues(
      of({ mustChangePassword: true, token: 'first-token', userdata: { userId: 7 } }),
      of({ token: 'real-token', userdata: { userId: 7 } }),
    );
    component.login();
    expect(component.mode).toBe('choose');
    expect(localStorage.getItem('user')).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();

    component.chooseForm.setValue({ newPassword: 'Own#Choice2026', confirm: 'Own#Choice2026' });
    login.chooseOwnPassword.and.returnValue(of({}));
    component.choosePassword();
    expect(login.chooseOwnPassword).toHaveBeenCalledWith('first-token', 7, 'Typed#ByAdmin1', 'Own#Choice2026');
    expect(login.adminLogin.calls.mostRecent().args[0]).toEqual({ email: 'asha', password: 'Own#Choice2026' });
    expect(JSON.parse(localStorage.getItem('user')!).token).toBe('real-token');
    await Promise.resolve();
    await Promise.resolve();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('keeps the card open with the API reason when the choice is refused, and refuses two different entries itself', () => {
    login.adminLogin.and.returnValue(of({ mustChangePassword: true, token: 't', userdata: { userId: 7 } }));
    component.login();

    component.chooseForm.setValue({ newPassword: 'Own#Choice2026', confirm: 'Other#2026xx' });
    component.choosePassword();
    expect(component.choiceDiffers).toBeTrue();
    expect(login.chooseOwnPassword).not.toHaveBeenCalled();

    component.chooseForm.setValue({ newPassword: 'password123', confirm: 'password123' });
    login.chooseOwnPassword.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: 'That password is one of the most used.' })));
    component.choosePassword();
    expect(component.mode).toBe('choose');
    expect(component.noticeIsError).toBeTrue();
    expect(component.notice).toContain('most used');
  });
  // Two-step sign-in (review 9b, 15 Dec 2026): after the password, the code from the authenticator app or a recovery code.
  it('asks for the app code after the password, then signs in; a recovery code goes as one', async () => {
    login.adminLogin.and.returnValue(of({ twoFactorRequired: true, challenge: 'ch-1' }));
    component.login();
    expect(component.mode).toBe('code');
    expect(localStorage.getItem('user')).toBeNull();

    component.twoFactorCode = '12';
    component.sendCode();
    expect(login.twoFactor).not.toHaveBeenCalled();
    expect(component.noticeIsError).toBeTrue();

    login.twoFactor.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: 'That code is not right.' })));
    component.twoFactorCode = '123 456';
    component.sendCode();
    expect(login.twoFactor).toHaveBeenCalledWith('ch-1', '123456', null);
    expect(component.mode).toBe('code');
    expect(component.notice).toContain('not right');

    component.useRecovery = true;
    component.twoFactorCode = 'k7m2q-x9p4r';
    login.twoFactor.and.returnValue(of({ token: 'real-token', userdata: { userId: 7 } }));
    component.sendCode();
    expect(login.twoFactor).toHaveBeenCalledWith('ch-1', null, 'k7m2q-x9p4r');
    expect(JSON.parse(localStorage.getItem('user')!).token).toBe('real-token');
    await Promise.resolve();
    await Promise.resolve();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('goes back to the password when the sign-in has run out of tries', () => {
    login.adminLogin.and.returnValue(of({ twoFactorRequired: true, challenge: 'ch-2' }));
    component.login();
    login.twoFactor.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: 'Too many wrong codes. Sign in again.' })));
    component.twoFactorCode = '999999';
    component.sendCode();
    expect(component.mode).toBe('signin');
    expect(component.signInError).toContain('Sign in again');
    expect(component.loginForm.value.password).toBe('');
  });

  // LOGIN-03 (31 Dec 2026): after a reset the page said "Your password has been changed", "Sign-in failed" and "Enter your password" at once.
  it('says only the news after a reset, and drops it at the next sign-in', () => {
    const refused = (): void => {
      login.adminLogin.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: 'Sign-in failed.' })));
      component.loginForm.markAllAsTouched();
      component.login();
      expect(component.signInError).toBe('Sign-in failed.');
    };
    refused();
    component.showForgot();
    component.backToSignIn();
    expect(component.signInError).toBeNull();
    expect(component.loginForm.value.password).withContext('what was typed is kept').toBe('Typed#ByAdmin1');

    refused();
    component.loginForm.controls['password'].markAsDirty();
    component.showForgot();
    component.mode = 'reset';
    component.resetForm.setValue({ code: '123456', newPassword: 'Own#Choice2026', confirm: 'Own#Choice2026' });
    login.resetWithCode.and.returnValue(of({}));
    component.resetPassword();
    expect(component.notice).toContain('has been changed');
    expect(component.signInError).toBeNull();
    expect(isWrong(component.loginForm.controls['password'])).withContext('empty, but nobody left it empty').toBeFalse();

    refused();
    expect(component.notice).withContext('the news is over').toBeNull();
  });

  it('takes a code that already arrived without asking for another one (LOGIN-06)', () => {
    component.showForgot();
    component.resetLogin = '  ';
    component.haveCode();
    expect(component.mode).withContext('the code belongs to an account: which one?').toBe('forgot');
    expect(component.notice).toBe('Enter your username or email address.');

    component.resetLogin = ' asha ';
    component.haveCode();
    expect(component.mode).toBe('reset');
    expect(component.notice).toBeNull();
    expect(login.requestResetCode).not.toHaveBeenCalled();

    component.resetForm.setValue({ code: '123456', newPassword: 'Own#Choice2026', confirm: 'Own#Choice2026' });
    login.resetWithCode.and.returnValue(of({}));
    component.resetPassword();
    expect(login.resetWithCode).toHaveBeenCalledOnceWith('asha', '123456', 'Own#Choice2026');
  });

  // 31 Dec 2026: the red line of the box that was left moved the button from under the pointer, and the click was lost.
  it('keeps the cursor in a wrong box while a button is pressed, and only then', () => {
    const press = (markup: string): boolean => {
      const place = document.createElement('div');
      place.innerHTML = markup;
      const event = new Event('mousedown', { cancelable: true });
      Object.defineProperty(event, 'target', { value: place.querySelector('span') });
      component.keepCursor(event);
      return event.defaultPrevented;
    };
    const button = '<button><span></span></button>';
    expect(press(button)).withContext('nothing is wrong').toBeFalse();
    component.loginForm.patchValue({ email: '' });
    expect(press(button)).toBeTrue();
    expect(press('<p><span></span></p>')).withContext('beside the buttons').toBeFalse();
    expect(press('<button disabled><span></span></button>')).withContext('a grey button: the box says why').toBeFalse();
    component.mode = 'reset';
    expect(press(button)).toBeTrue();
    component.mode = 'forgot';
    expect(press(button)).withContext('a card without red lines').toBeFalse();
  });

  // LOGIN-01 (31 Dec 2026): with the permissions out of reach the person landed on Change password, with an empty menu and no word why.
  describe('an account whose details do not load', () => {
    const settled = () => new Promise(resolve => setTimeout(resolve));
    const lost = new HttpErrorResponse({ status: 0 });

    it('says why, tries again, and only then opens the app', async () => {
      permissions.userId = null;
      permissions.loadError = lost;
      login.adminLogin.and.returnValue(of({ token: 'real-token', userdata: { userId: 7 } }));
      component.login();
      await settled();
      expect(permissions.clear).withContext('nothing of the person before').toHaveBeenCalledBefore(permissions.load);
      expect(component.mode).toBe('details');
      expect(component.notice).toContain('did not respond');
      expect(component.busy).toBeFalse();
      expect(router.navigateByUrl).not.toHaveBeenCalled();

      permissions.load.and.callFake(() => { permissions.userId = 7; return Promise.resolve(); });
      component.tryAgain();
      component.tryAgain();
      await settled();
      expect(permissions.load).withContext('one more, however often the button is pressed').toHaveBeenCalledTimes(2);
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/dashboard');
    });

    it('is said too when a page sends the person here, but not while they are signing out', () => {
      localStorage.setItem('user', JSON.stringify({ token: `x.${btoa(JSON.stringify({ exp: 4102444800 }))}.y` }));
      permissions.userId = null;
      permissions.loadError = lost;
      const opened = () => TestBed.createComponent(LoginComponent).componentInstance;
      expect(opened().mode).toBe('details');
      session.isLeaving = true;
      expect(opened().mode).toBe('signin');
    });

    it('can be left by signing out', async () => {
      component.mode = 'details';
      await component.signOut();
      expect(session.signOut).toHaveBeenCalledOnceWith({ retireOnServer: true });
      expect(component.mode).toBe('signin');
      expect(component.loginForm.value).toEqual({ email: 'asha', password: '' });
      expect(component.notice).toBeNull();
    });
  });
});
