import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { LoginComponent } from './login.component';
import { LoginService } from '../../shared/services/login.service';
import { PermissionService } from '../../shared/services/permission.service';
import { PrototypeSkinService } from '../../shared/services/prototype-skin.service';

// Review 9b, week-one gaps (15 Dec 2026): someone whose password an administrator set chooses their own straight after signing in.
describe('LoginComponent: choosing your own password', () => {
  let login: jasmine.SpyObj<LoginService>;
  let router: jasmine.SpyObj<Router>;
  let component: LoginComponent;

  beforeEach(() => {
    localStorage.removeItem('user');
    login = jasmine.createSpyObj<LoginService>('LoginService', ['adminLogin', 'chooseOwnPassword', 'requestResetCode', 'resetWithCode']);
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: LoginService, useValue: login },
        { provide: Router, useValue: router },
        { provide: PermissionService, useValue: { load: () => Promise.resolve(), homePath: () => '/dashboard' } },
        { provide: PrototypeSkinService, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(LoginComponent, { set: { template: '', styleUrls: [], imports: [] } });
    component = TestBed.createComponent(LoginComponent).componentInstance;
    component.loginForm.setValue({ email: 'asha', password: 'Typed#ByAdmin1' });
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
});
