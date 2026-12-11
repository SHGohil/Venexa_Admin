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
    this.detailsLoadFailed = false;
    this.http.get<any>(`${environment.backendAPIURL}/me/details`).subscribe({
      next: d => {
        this.details = d;
        this.email = d.email ?? '';
        this.mobile = d.mobileNumber ?? '';
        this.cdr.markForCheck();
      },
      // It kept its loading placeholder for good, with Save off and nothing said.
      error: () => { this.detailsLoadFailed = true; this.cdr.markForCheck(); },
    });
  }

  /** My details could not be loaded. */
  detailsLoadFailed = false;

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

  changepassword(){
    this.router.navigateByUrl('/resetpassword')
  }
}
