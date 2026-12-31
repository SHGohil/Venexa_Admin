import { Component, ChangeDetectionStrategy, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { SharedModule } from "src/app/shared/shared.module";
import { FormBuilder, Validators, FormGroup } from "@angular/forms";
import { HttpErrorResponse } from "@angular/common/http";
import { ActivatedRoute, Router } from "@angular/router";
import {LoginService} from '../../shared/services/login.service'
import { PermissionService } from '../../shared/services/permission.service';
import { SessionService, safeReturnUrl } from '../../shared/services/session.service';
import { AdminGuard } from '../../shared/guard/admin.guard';
import { PrototypeSkinService } from '../../shared/services/prototype-skin.service';
import { SERVER_FAULT, apiErrorText, apiRefusalText, technicalReason } from 'src/app/shared/utils/api-error';
import { putCursor } from 'src/app/shared/utils/put-cursor';
import { notBlank } from 'src/app/shared/validators/related-fields';
import { environment } from 'src/environments/environment';

/**
 * Which card the page shows: signing in, asking for a reset code, using it, choosing your own password after an administrator set it,
 * the two-step code, or "details": signed in, but what the person may do could not be loaded.
 */
type LoginMode = 'signin' | 'forgot' | 'reset' | 'choose' | 'code' | 'details';

@Component({
    selector: "app-login",
    templateUrl: "./login.component.html",
    styleUrls: ["./login.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [CommonModule, SharedModule],
    host: { '(mousedown)': 'keepCursor($event)' }
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  router = inject(Router);
  loginservice = inject(LoginService);
  private permissions = inject(PermissionService);
  private readonly session = inject(SessionService);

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

  /**
   * An administrator set this person's password and asked them to choose their own: the sign-in gave a token that opens only the
   * password change. Kept in memory for the choose card, never saved, so leaving the page means signing in again.
   */
  private pending: { userId: number; token: string; login: string; password: string } | null = null;
  chooseForm: FormGroup;

  /** Two-step sign-in: the challenge the password step gave, waiting for the code from the authenticator app. */
  private challenge: { id: string; login: string; password: string } | null = null;
  /** The six digits from the app, or a recovery code when useRecovery is on. */
  twoFactorCode = '';
  useRecovery = false;

  constructor() {
    // UI-16: sent here because the session ended by itself; read from this navigation only, so a reload does not say it again. When
    // the app is opened with an ended session, this page is drawn just after that navigation is over.
    const arrival = this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation();
    this.notice = arrival?.extras.state?.['sessionEnded'] ?? null;
    this.loginForm = this.fb.group({
      email: ['', notBlank],
      password: ['', Validators.required],
    });
    this.resetForm = this.fb.group({
      code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', Validators.required],
    });
    this.chooseForm = this.fb.group({
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', Validators.required],
    });
    // sent here by a page that could not tell whether this person may open it (`PermissionGuard`), or by the site's own address
    if (AdminGuard.isSignedIn() && !this.session.isLeaving) { this.accountNotLoaded(); }
  }

  login() {
      if (this.busy) { return; }
      const user = {
        email: this.loginForm.value["email"],
        password: this.loginForm.value["password"],
      };

      this.busy = true;
      this.signInError = null;
      this.notice = null;   // "Your password has been changed" stayed above a later sign-in that failed (LOGIN-03)
      this.loginservice.adminLogin(user).subscribe(apidata=>{
        const step = apidata as { twoFactorRequired?: boolean; challenge?: string };
        if (step?.twoFactorRequired && step.challenge) {
          // two-step sign-in: the code from the authenticator app comes next
          this.busy = false;
          this.challenge = { id: step.challenge, login: user.email, password: user.password };
          this.twoFactorCode = '';
          this.useRecovery = false;
          this.notice = null;
          this.mode = 'code';
          putCursor('#twoFactorCode');
          return;
        }
        this.afterSignIn(apidata, user);
      },
      (error: HttpErrorResponse) => {
         this.busy = false;
         // R-41: said on the card, beside the fields, like the forgot-password refusals (a pop-up had to be dismissed first)
         this.signInError = LoginComponent.signInRefusal(error);
         // refused for what was typed: ready to type it again. After a fault of the server the cursor stays on the button, to try again.
         if (error.status === 400 || error.status === 401) { this.retypePassword(); }
      })
  }

  /** The cursor in the password box with what was typed selected, so that typing replaces it. */
  private retypePassword() {
    putCursor('#password');
    setTimeout(() => document.querySelector<HTMLInputElement>('#password')?.select());
  }

  /** "Lost your phone? Use a recovery code", and back: the box is another one. */
  switchCodeKind() {
    this.useRecovery = !this.useRecovery;
    this.twoFactorCode = '';
    this.notice = null;
    putCursor('#twoFactorCode');
  }

  /** Sends the authenticator (or recovery) code; signs in on success, or says why not and, after the last try, goes back. */
  sendCode() {
    if (this.busy) { return; }
    const challenge = this.challenge;
    if (!challenge) { this.backToSignIn(); return; }
    const code = this.twoFactorCode.trim();
    if (!code || (!this.useRecovery && !/^\d{6}$/.test(code.replace(/\s/g, '')))) {
      this.notice = this.useRecovery ? 'Type one of your recovery codes.' : 'Type the 6 digits your authenticator app shows.';
      this.noticeIsError = true;
      putCursor('#twoFactorCode');
      return;
    }
    this.busy = true;
    this.notice = null;
    const user = { email: challenge.login, password: challenge.password };
    this.loginservice.twoFactor(challenge.id, this.useRecovery ? null : code.replace(/\s/g, ''), this.useRecovery ? code : null).subscribe({
      next: apidata => { this.challenge = null; this.afterSignIn(apidata, user); },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        const text = apiErrorText(e, 'The code could not be checked. Please try again.');
        if (/sign in again/i.test(text)) {
          this.loginForm.patchValue({ password: '' });
          this.backToSignIn(null);
          this.signInError = text;
          return;
        }
        this.notice = text;
        this.noticeIsError = true;
        this.twoFactorCode = '';
        putCursor('#twoFactorCode');
      },
    });
  }

  /** The password (and the code, with two-step sign-in) were right: choose your own password first if asked, else in. */
  private afterSignIn(apidata: unknown, user: { email: string; password: string }) {
    const answer = apidata as { mustChangePassword?: boolean; token?: string; userdata?: { userId?: number } };
    if (answer?.mustChangePassword && answer.token && answer.userdata?.userId) {
      // the password was typed by an administrator: choose your own before anything else (nothing is saved yet)
      this.busy = false;
      this.pending = { userId: answer.userdata.userId, token: answer.token, login: user.email, password: user.password };
      this.chooseForm.reset();
      this.notice = null;
      this.mode = 'choose';
      putCursor('#chooseNew');
      return;
    }

    // The refresh token is an HttpOnly cookie now; drop it here too in case an older API still sends it in the body.
    const saved: any = { ...(apidata as any) };
    delete saved.refreshToken;
    localStorage.setItem("user", JSON.stringify(saved));
    this.permissions.clear();   // nothing left of whoever used this browser before, should this person's own not load
    void this.openApp();
  }

  /**
   * Leaves for the app once it is known what this person may do: the route guards read it, and without it every screen looks
   * forbidden. It used to go on without it when it could not be loaded, to Change password with an empty menu and no word why; now
   * a card says so and offers to try again (LOGIN-01, 31 Dec 2026).
   *
   * Goes back to the page that sent them here (a guarded address, or an expired session) when it is an address inside the app
   * (F7: it was set but ignored); otherwise to their home screen. The route guards still decide whether they may open it.
   */
  private async openApp(): Promise<void> {
    this.busy = true;
    this.notice = null;
    try {
      await this.permissions.load();
      if (this.permissions.userId === null) {
        this.accountNotLoaded();
        return;
      }
      const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
      await this.router.navigateByUrl(returnUrl ?? this.permissions.homePath());
    } finally {
      this.busy = false;
    }
  }

  private accountNotLoaded() {
    this.mode = 'details';
    this.notice = apiErrorText(this.permissions.loadError, 'Please try again. If it keeps happening, contact support.');
    this.noticeIsError = true;
    putCursor('#tryAgain');
  }

  tryAgain() {
    if (!this.busy) { void this.openApp(); }
  }

  /** The way out of that card: the login is saved by then, so going back to the sign-in card alone would leave them signed in. */
  async signOut() {
    if (this.busy) { return; }
    await this.session.signOut({ retireOnServer: true });
    this.loginForm.patchValue({ password: '' });
    this.backToSignIn();
  }

  /** Why the last sign-in was refused, shown on the card; cleared on the next attempt. */
  signInError: string | null = null;

  /**
   * Why sign-in was refused, in words a person can act on. The API words it itself: one message for an unknown name, a wrong
   * password and a locked account (so sign-in cannot reveal which accounts exist), naming the lockout rule. An older API's
   * misspelt "did not register" text is still replaced. An answer without words is blamed on what was typed only when it can be: a
   * server fault and the limit on tries said "Wrong username or password" too (UI-15, 23 Dec 2026).
   */
  static signInRefusal(error: HttpErrorResponse): string {
    const said = apiRefusalText(error);
    if (said && !/did not regist/i.test(said)) return said;
    // the sign-in address itself refused or missing is a fault of the installation, not something the person can see or ask for
    if (error?.status === 403 || error?.status === 404) return SERVER_FAULT;
    return technicalReason(error) ?? 'Wrong username or password.';
  }

  showPassword(){
    this.show = !this.show
  }

  /**
   * Leaving an empty box shows its red line, which moves the buttons below it: a press that began on "Send a new code" ended beside it
   * and did nothing, so the first click was lost (31 Dec 2026). While a box is wrong, pressing a button does not take the cursor out
   * of it, so nothing moves before the click.
   */
  keepCursor(press: Event) {
    const forms: Partial<Record<LoginMode, FormGroup>> = { signin: this.loginForm, reset: this.resetForm, choose: this.chooseForm };
    if (forms[this.mode]?.invalid && (press.target as Element).closest('button:enabled')) { press.preventDefault(); }
  }

  // ---- forgot password ------------------------------------------------------------------------------------------------

  showForgot() {
    this.mode = 'forgot';
    this.resetLogin = this.loginForm.value['email'] ?? '';
    this.notice = null;
    putCursor('#resetLogin');
  }

  backToSignIn(message: string | null = null) {
    this.mode = 'signin';
    this.pending = null;
    this.challenge = null;
    this.notice = message;
    this.noticeIsError = false;
    // A new start: the refusal and the red boxes from before the reset stood under "Your password has been changed" (LOGIN-03).
    this.signInError = null;
    this.loginForm.markAsUntouched();
    this.loginForm.markAsPristine();
    this.resetForm.reset();
    putCursor(this.loginForm.controls['email'].valid ? '#password' : '#email');
  }

  /** The name typed on the forgot-password card, or '' after asking for it there. */
  private nameForReset(): string {
    const login = (this.resetLogin ?? '').trim();
    if (!login) {
      this.notice = 'Enter your username or email address.';
      this.noticeIsError = true;
      putCursor('#resetLogin');
    }
    return login;
  }

  /**
   * Straight to the code card. A reload loses that card (a phone does it by itself when someone comes back from the mail app), and the
   * only way back was a new code, which cancels the one just received; only a few an hour are sent (LOGIN-06, 31 Dec 2026).
   */
  haveCode() {
    if (this.busy) { return; }
    const login = this.nameForReset();
    if (!login) { return; }
    this.resetLogin = login;
    this.notice = null;
    this.mode = 'reset';
    putCursor('#resetCode');
  }

  requestCode() {
    if (this.busy) { return; }
    const login = this.nameForReset();
    if (!login) { return; }
    this.busy = true;
    this.notice = null;
    this.loginservice.requestResetCode(login).subscribe({
      next: r => {
        this.busy = false;
        this.resetLogin = login;
        this.mode = 'reset';
        this.notice = r?.message ?? 'If that account exists and has an email address, a code is on its way.';
        this.noticeIsError = false;
        putCursor('#resetCode');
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

  get choiceDiffers(): boolean {
    const v = this.chooseForm.value;
    return !!v.confirm && v.newPassword !== v.confirm;
  }

  /** Sets the password the person chose, then signs them in with it (the first token ended with the change). */
  choosePassword() {
    const pending = this.pending;
    if (!pending) { this.backToSignIn(); return; }
    if (this.busy) { return; }
    if (this.chooseForm.invalid || this.choiceDiffers) {
      this.chooseForm.markAllAsTouched();
      if (this.chooseForm.valid) { putCursor('#chooseConfirm'); }
      return;
    }
    const chosen: string = this.chooseForm.value.newPassword;
    this.busy = true;
    this.notice = null;
    this.loginservice.chooseOwnPassword(pending.token, pending.userId, pending.password, chosen).subscribe({
      next: () => {
        this.pending = null;
        this.loginForm.patchValue({ email: pending.login, password: chosen });
        this.mode = 'signin';
        this.busy = false;
        this.login();
      },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.notice = apiErrorText(e, 'The password was not changed. Please try again.');
        this.noticeIsError = true;
        if (e.status === 400) { putCursor('#chooseNew'); }
      },
    });
  }

  resetPassword() {
    if (this.busy) { return; }
    if (this.resetForm.invalid || this.passwordsDiffer) {
      this.resetForm.markAllAsTouched();
      if (this.resetForm.valid) { putCursor('#confirmPassword'); }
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
        if (e.status === 400) { putCursor(/\bcode\b/i.test(this.notice) ? '#resetCode' : '#newPassword'); }   // the one it is about
      },
    });
  }
}
