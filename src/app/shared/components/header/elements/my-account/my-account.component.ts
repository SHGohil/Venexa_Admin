import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, TemplateRef } from "@angular/core";
import { HttpErrorResponse } from "@angular/common/http";
import { ModalRef, ModalService } from "src/app/shared/services/modal.service";
import { ToastService } from "src/app/shared/services/toast.service";
import { Router } from "@angular/router";
import { HttpClient } from "@angular/common/http";
import { environment } from "src/environments/environment";
import { PermissionService } from "src/app/shared/services/permission.service";
import { skipGlobalErrorDialog } from "src/app/shared/interceptors/http-error.context";

@Component({
    selector: "app-my-account",
    templateUrl: "./my-account.component.html",
    styleUrls: ["./my-account.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MyAccountComponent implements OnInit {
  public userName: string;
  roleid: any;
  username: any;

  /** The signed-in person's role name (from GET /api/me), shown in the account menu. */
  get roleName(): string {
    return this.permissions.roleName;
  }

  get initials(): string {
    return (this.username || "?").toString().trim().slice(0, 2).toUpperCase();
  }

  constructor(public router: Router, private permissions: PermissionService, private http: HttpClient,
              private modal: ModalService, private toast: ToastService, private cdr: ChangeDetectorRef) {

    let user;
    if (typeof window !== 'undefined' && window.localStorage) {
      user = localStorage.getItem('user');
    }
    var userdata = JSON.parse(user);
    this.username = userdata.userdata.userName;
    if (JSON.parse(localStorage.getItem("user"))) {
    } else {
    }
  }

  ngOnInit() {}
  redirect(id){
   
      this.router.navigateByUrl(id)
    
  }
  logoutFunc() {
    // Retire the refresh token on the server (the browser sends its HttpOnly cookie) and clear the cookie.
    this.http.post(`${environment.backendAPIURL}/Login/logout`, {}, { withCredentials: true }).subscribe({ error: () => {} });
    this.permissions.clear();
    localStorage.clear();
    localStorage.removeItem('user')
    this.router.navigateByUrl('auth/login');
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
    this.http.get<any>(`${environment.backendAPIURL}/me/details`).subscribe(d => {
      this.details = d;
      this.email = d.email ?? '';
      this.mobile = d.mobileNumber ?? '';
      this.cdr.markForCheck();
    });
  }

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
        this.detailsError = typeof e.error === 'string' && e.error ? e.error : 'Your details could not be saved. Please try again.';
        this.cdr.markForCheck();
      },
    });
  }

  changepassword(){
    this.router.navigateByUrl('/resetpassword')
  }
}
