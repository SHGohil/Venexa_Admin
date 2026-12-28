import { Component, ChangeDetectionStrategy, ChangeDetectorRef, TemplateRef, inject } from "@angular/core";
import { HttpErrorResponse } from "@angular/common/http";
import { ModalRef, ModalService } from "src/app/shared/services/modal.service";
import { ToastService } from "src/app/shared/services/toast.service";
import { Router } from "@angular/router";
import { HttpClient } from "@angular/common/http";
import { environment } from "src/environments/environment";
import { PermissionService } from "src/app/shared/services/permission.service";
import { skipGlobalErrorDialog } from "src/app/shared/interceptors/http-error.context";
import { SessionService } from "src/app/shared/services/session.service";
import { readStoredUser } from "src/app/shared/services/auth-token";
import { apiErrorText } from 'src/app/shared/utils/api-error';
import * as FileSaver from 'file-saver';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';

/** GET api/me/two-factor */
export interface TwoFactorStatus { enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number }
/** POST api/me/two-factor/setup */
export interface TwoFactorSetup { secret: string; otpAuthUri: string; qrImage: string }
type TwoFactorStep = 'status' | 'password' | 'scan' | 'codes';
type TwoFactorPurpose = 'setup' | 'disable' | 'renew';

@Component({
    selector: "app-my-account",
    templateUrl: "./my-account.component.html",
    styleUrls: ["./my-account.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MyAccountComponent {
  router = inject(Router);
  private permissions = inject(PermissionService);
  private http = inject(HttpClient);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  public userName: string;
  roleid: any;
  username: any;
  private readonly session = inject(SessionService);

  /** The signed-in person's role name (from GET /api/me), shown in the account menu. */
  get roleName(): string {
    return this.permissions.roleName;
  }

  get initials(): string {
    return (this.username || "?").toString().trim().slice(0, 2).toUpperCase();
  }

  constructor() {

    // Nothing stored (signed out in another tab, or the session just ended) or an unreadable value: no name, not a crash (F7).
    this.username = readStoredUser()?.userdata?.userName ?? '';
  }

  redirect(id){
   
      this.router.navigateByUrl(id)
    
  }
  logoutFunc() {
    // Retires the refresh token on the server and removes only this session's keys: localStorage.clear() also wiped the
    // theme and the other preferences (F7).
    this.session.signOut({ retireOnServer: true });
  }

  // ---- G-22: My details ------------------------------------------------------------------------
  details: { userName: string | null; email: string | null; mobileNumber: string | null } | null = null;
  email = '';
  mobile = '';
  currentPassword = '';
  detailsError: string | null = null;
  savingDetails = false;

  get emailChanged(): boolean {
    return !!this.details && this.email.trim().toLowerCase() !== (this.details.email ?? '').trim().toLowerCase();
  }

  private get detailsDirty(): boolean {
    return !!this.details && (this.emailChanged || this.mobile.trim() !== (this.details.mobileNumber ?? '').trim());
  }

  openDetails(template: TemplateRef<unknown>): void {
    this.details = null;
    this.detailsError = null;
    this.currentPassword = '';
    this.modal.open(template, { size: 'sm', isDirty: () => this.detailsDirty && !this.savingDetails });
    this.detailsLoadFailed = '';
    this.http.get<any>(`${environment.backendAPIURL}/me/details`).subscribe({
      next: d => {
        this.details = d;
        this.email = d.email ?? '';
        this.mobile = d.mobileNumber ?? '';
        this.cdr.markForCheck();
      },
      // It kept its loading placeholder for good, with Save off and nothing said.
      error: e => { this.detailsLoadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** My details could not be loaded. */
  detailsLoadFailed = '';

  saveDetails(ref: ModalRef): void {
    if (!this.details || this.savingDetails) { return; }
    if (!this.detailsDirty) { ref.close(); return; }
    this.savingDetails = true;
    this.detailsError = null;
    const body = { email: this.email.trim() || null, mobileNumber: this.mobile.trim() || null, currentPassword: this.currentPassword || null };
    this.http.post(`${environment.backendAPIURL}/me/details`, body, { context: skipGlobalErrorDialog() }).subscribe({
      next: () => { this.savingDetails = false; ref.close(); this.toast.success('Saved', 'Your details are updated.'); },
      error: (e: HttpErrorResponse) => {
        this.savingDetails = false;
        this.detailsError = apiErrorText(e, 'Your details could not be saved. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }

  // ---- two-step sign-in (review 9b, week-one gaps, 15 Dec 2026) -------------------------------------------------------------
  tf: TwoFactorStatus | null = null;
  tfLoadFailed = '';
  tfStep: TwoFactorStep = 'status';
  tfPurpose: TwoFactorPurpose = 'setup';
  tfPassword = '';
  tfCode = '';
  tfSetup: TwoFactorSetup | null = null;
  /** The recovery codes, shown once after switching on or renewing. */
  tfCodes: string[] = [];
  tfError: string | null = null;
  tfBusy = false;

  openTwoFactor(template: TemplateRef<unknown>): void {
    this.tfStep = 'status';
    this.tfCodes = [];
    this.tfSetup = null;
    this.tfError = null;
    // closing while the recovery codes are on screen asks first: they are not shown again
    this.modal.open(template, { size: 'md', isDirty: () => this.tfStep === 'codes' || this.tfStep === 'scan' });
    this.loadTwoFactor();
  }

  loadTwoFactor(): void {
    this.tf = null;
    this.tfLoadFailed = '';
    this.http.get<TwoFactorStatus>(`${environment.backendAPIURL}/me/two-factor`, { context: skipGlobalErrorDialog() }).subscribe({
      next: s => { this.tf = s; this.cdr.markForCheck(); },
      error: e => { this.tfLoadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** Each change asks for the password first. */
  askPassword(purpose: TwoFactorPurpose): void {
    this.tfPurpose = purpose;
    this.tfPassword = '';
    this.tfError = null;
    this.tfStep = 'password';
    this.tfWrong = false;
  }

  /** The password was left empty, or the code is not 6 digits: said under the box. */
  tfWrong = false;

  submitPassword(): void {
    if (this.tfBusy) { return; }
    this.tfWrong = !this.tfPassword;
    if (this.tfWrong) { this.tfError = null; goToFirstMistake(); return; }
    const body = { currentPassword: this.tfPassword };
    const url = `${environment.backendAPIURL}/me/two-factor/` + ({ setup: 'setup', disable: 'disable', renew: 'recovery-codes' } as const)[this.tfPurpose];
    this.tfBusy = true;
    this.tfError = null;
    this.http.post<any>(url, body, { context: skipGlobalErrorDialog() }).subscribe({
      next: r => {
        this.tfBusy = false;
        this.tfPassword = '';
        if (this.tfPurpose === 'setup') { this.tfSetup = r as TwoFactorSetup; this.tfCode = ''; this.tfStep = 'scan'; }
        else if (this.tfPurpose === 'renew') { this.tfCodes = (r?.codes ?? []) as string[]; this.tfStep = 'codes'; }
        else { this.tfStep = 'status'; this.loadTwoFactor(); this.toast.success('Two-step sign-in off', 'You sign in with your password alone now.'); }
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => { this.tfBusy = false; this.tfError = apiErrorText(e, 'That did not work. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  confirmCode(): void {
    if (this.tfBusy) { return; }
    const code = this.tfCode.replace(/\s/g, '');
    this.tfWrong = !/^\d{6}$/.test(code);
    if (this.tfWrong) { this.tfError = null; goToFirstMistake(); return; }
    this.tfBusy = true;
    this.tfError = null;
    this.http.post<{ codes: string[] }>(`${environment.backendAPIURL}/me/two-factor/enable`, { code }, { context: skipGlobalErrorDialog() }).subscribe({
      next: r => { this.tfBusy = false; this.tfSetup = null; this.tfCodes = r?.codes ?? []; this.tfStep = 'codes'; this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => { this.tfBusy = false; this.tfError = apiErrorText(e, 'That code is not right.'); this.cdr.markForCheck(); },
    });
  }

  copyCodes(): void {
    navigator.clipboard?.writeText(this.tfCodes.join('\n')).then(() => this.toast.success('Copied', 'Keep them somewhere safe, away from your phone.'), () => {});
  }

  downloadCodes(): void {
    const text = ['TithiBook recovery codes for ' + (this.username || 'your account'), 'Each works once, when you cannot use your authenticator app.', '', ...this.tfCodes, ''].join('\r\n');
    FileSaver.saveAs(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'tithibook-recovery-codes.txt');
  }

  /** The codes are saved: back to the status, now on. */
  doneWithCodes(): void {
    this.tfCodes = [];
    this.tfStep = 'status';
    this.loadTwoFactor();
  }

  changepassword(){
    this.router.navigateByUrl('/resetpassword')
  }
}
