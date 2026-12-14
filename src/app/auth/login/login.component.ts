import { Component, ChangeDetectionStrategy, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { SharedModule } from "src/app/shared/shared.module";
import { FormBuilder, Validators, FormGroup } from "@angular/forms";
import { HttpErrorResponse } from "@angular/common/http";
import { ActivatedRoute, Router } from "@angular/router";
import {LoginService} from '../../shared/services/login.service'
import { PermissionService } from '../../shared/services/permission.service';
import { safeReturnUrl } from '../../shared/services/session.service';
import { PrototypeSkinService } from '../../shared/services/prototype-skin.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { environment } from 'src/environments/environment';

/** Which card the page shows: signing in, asking for a reset code, or using it. */
type LoginMode = 'signin' | 'forgot' | 'reset';

@Component({
    selector: "app-login",
    templateUrl: "./login.component.html",
    styleUrls: ["./login.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [CommonModule, SharedModule]
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  router = inject(Router);
  loginservice = inject(LoginService);
  private permissions = inject(PermissionService);

  public newUser = false;
  public loginForm: FormGroup;
  public show: boolean = false
  /** Shows the new password (and its repeat) as text on the reset card. */
  showNew = false;
  /** Asked for here so the design system is on when the app opens straight on this page. */
  readonly skin = inject(PrototypeSkinService);
  public errorMessage: any;
  /** This deployment cannot reach its API (assets/config.json missing or wrong): said before anyone tries to sign in (review GL-9). */
  readonly configProblem = environment.configProblem;

  mode: LoginMode = 'signin';
  /** Username or email typed on the forgot-password card, carried to the reset card. */
  resetLogin = '';
  resetForm: FormGroup;
  busy = false;
  /** A line shown on the card: what happened, or why something was refused (the API's own words). */
  notice: string | null = null;
  noticeIsError = false;

  private readonly route = inject(ActivatedRoute);

  constructor() {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required]],
      password: ['', Validators.required],
    });
    this.resetForm = this.fb.group({
      code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', Validators.required],
    });
  }

  login() {
      const user = {
        email: this.loginForm.value["email"],
        password: this.loginForm.value["password"],
      };

      this.busy = true;
      this.signInError = null;
      this.loginservice.adminLogin(user).subscribe(apidata=>{

        // The refresh token is an HttpOnly cookie now; drop it here too in case an older API still sends it in the body.
        const saved: any = { ...(apidata as any) };
        delete saved.refreshToken;
        localStorage.setItem("user", JSON.stringify(saved));
        // Load what this person may do before leaving the login page: the route guards read it, and
        // without it every screen looks forbidden and the user lands on the fallback page.
        // Back to the page that sent them here (a guarded address, or an expired session) when it is an address inside the app
        // (F7: it was set but ignored); otherwise their home screen. The route guards still decide whether they may open it.
        const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
        this.permissions.load().then(() => this.router.navigateByUrl(returnUrl ?? this.permissions.homePath())).finally(() => { this.busy = false; });
      },
      (error: HttpErrorResponse) => {
         this.busy = false;
         // R-41: said on the card, beside the fields, like the forgot-password refusals (a pop-up had to be dismissed first)
         this.signInError = LoginComponent.signInRefusal(error);
      })
  }

  /** Why the last sign-in was refused, shown on the card; cleared on the next attempt. */
  signInError: string | null = null;

  /**
   * Why sign-in was refused, in words a person can act on. The API words it itself: one message for an unknown name, a wrong
   * password and a locked account (so sign-in cannot reveal which accounts exist), naming the lockout rule. An older API's
   * misspelt "did not register" text is still replaced.
   */
  static signInRefusal(error: HttpErrorResponse): string {
    const body = typeof error?.error === 'string' ? error.error.trim() : '';
    if (error?.status === 0) return 'The server did not respond. Check your connection and try again.';
    if (!body || /did not regist/i.test(body)) return 'Wrong username or password.';
    return body;
  }

  showPassword(){
    this.show = !this.show
  }

  // ---- forgot password ------------------------------------------------------------------------------------------------

  showForgot() {
    this.mode = 'forgot';
    this.resetLogin = this.loginForm.value['email'] ?? '';
    this.notice = null;
  }

  backToSignIn(message: string | null = null) {
    this.mode = 'signin';
    this.notice = message;
    this.noticeIsError = false;
    this.resetForm.reset();
  }

  requestCode() {
    const login = (this.resetLogin ?? '').trim();
    if (!login) {
      this.notice = 'Enter your username or email address.';
      this.noticeIsError = true;
      return;
    }
    this.busy = true;
    this.notice = null;
    this.loginservice.requestResetCode(login).subscribe({
      next: r => {
        this.busy = false;
        this.resetLogin = login;
        this.mode = 'reset';
        this.notice = r?.message ?? 'If that account exists and has an email address, a code is on its way.';
        this.noticeIsError = false;
      },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.notice = apiErrorText(e, 'The code could not be requested. Please try again in a minute.');
        this.noticeIsError = true;
      },
    });
  }

  get passwordsDiffer(): boolean {
    const v = this.resetForm.value;
    return !!v.confirm && v.newPassword !== v.confirm;
  }

  resetPassword() {
    if (this.resetForm.invalid || this.passwordsDiffer) {
      this.resetForm.markAllAsTouched();
      return;
    }
    const v = this.resetForm.value;
    this.busy = true;
    this.notice = null;
    this.loginservice.resetWithCode(this.resetLogin, String(v.code).trim(), v.newPassword).subscribe({
      next: () => {
        this.busy = false;
        this.loginForm.patchValue({ email: this.resetLogin, password: '' });
        this.backToSignIn('Your password has been changed. Sign in with the new one.');
      },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.notice = apiErrorText(e, 'The password was not changed. Please try again.');
        this.noticeIsError = true;
      },
    });
  }
}
