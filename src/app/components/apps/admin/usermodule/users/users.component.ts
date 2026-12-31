import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';

import {HandoverChoices, UsersService} from '../../../../../shared/services/users.service'
import { ModalService } from 'src/app/shared/services/modal.service';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PermissionInfo } from 'src/app/shared/services/roles.service';
import { UserAccessDetail, UserAccessService, UserOverride } from 'src/app/shared/services/user-access.service';


import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { readStoredUser } from 'src/app/shared/services/auth-token';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { Latest } from 'src/app/shared/utils/latest';
import { menuClosed } from 'src/app/shared/utils/menu-closed';
import { pageError } from '../../../../../shared/utils/page-error';
/**
 * 10 to 15 digits, as the API checks (spaces, '+' and '-' allowed, for numbers saved before this rule): a one-digit number used to
 * be accepted (review A15).
 */
export function mobileRule(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  const digits = value.replace(/\D/g, '').length;
  return digits < 10 || digits > 15 || /[^\d +-]/.test(value) ? { mobile: true } : null;
}

@Component({
    selector: 'app-users',
    templateUrl: './users.component.html',
    styleUrls: ['./users.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UsersComponent implements OnInit {
  private userservice = inject(UsersService);
  private modalService = inject(ModalService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  perm = inject(PermissionService);
  private userAccess = inject(UserAccessService);

  /** Page of the users on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
userdata: any[];
  // Without this, "still loading" and "no users" were the same blank
  // table - no rows, no message either way.
  usersLoading = true;
  // Client-side only - userdata is already the full, non-paginated list, so
  // there's no API/pagination change needed to support this.
  searchTerm = '';
  /** Which accounts the list shows: every one, those that can sign in, or those switched off. */
  statusFilter: 'all' | 'active' | 'off' = 'all';
  /** The list could not be loaded: said as such, not as "no users". */
  usersFailed = '';

  get activeCount(): number { return (this.userdata ?? []).filter(u => u.isActive !== false).length; }
  get offCount(): number { return (this.userdata ?? []).filter(u => u.isActive === false).length; }

  get filteredUsers(): any[] {
    if (!this.userdata) {
      return this.userdata;
    }
    const byStatus = this.statusFilter === 'all' ? this.userdata
      : this.userdata.filter(u => (this.statusFilter === 'off') === (u.isActive === false));
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) {
      return byStatus;
    }
    return byStatus.filter(u =>
      (u.userName || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.mobileNumber || '').toString().toLowerCase().includes(term)
    );
  }
  rolesdata: object;
  public show: boolean = false
  userForm: FormGroup;
  flag: number;
  /** The role the user being edited had when the dialog opened, to spot a role change. */
  private originalRoleId: number | null = null;
  loginid: any;
  tableItem$: any;
  total$: any;

constructor(){
  // A login saved by an older build may have no `userdata`: read it without throwing (the screen used to fail to open).
  const signedIn = readStoredUser()?.userdata;
  this.loginid = signedIn?.userId ?? null;
}

ngOnInit(): void {

  this.userForm = this.fb.group({
    "userId": [''] ,
    "userName": ['', [Validators.required]],
    "mobileNumber": ['', [Validators.required, mobileRule]],
    "email": ['', [Validators.required, Validators.email]],
    "password": ['', Validators.required],
    "roleId": ['', [Validators.required]],
    // the person chooses their own password at their next sign-in (ticked unless the admin unticks it)
    "mustChangePassword": [true],
  });

  this.getusers();
  // The role list only feeds the add/edit form, which only people who manage users can open.
  if (this.perm.has('users.manage')) {
    this.getRoles();
  }
}
onPhoneNumberInput(event: any) {
  const input = event.target;
  let value = input.value;
  // Remove non-digit characters
  value = value.replace(/\D/g, '');
  // Limit the input to 15 digits
  if (value.length > 15) {
      value = value.slice(0, 15);
  }
  // Update the input value
  input.value = value;
  // Update the form control value
  this.userForm.get('mobileNumber').setValue(value, { emitEvent: false });
}
getusers(){
  this.usersFailed = '';
  this.userservice.getUsers().subscribe({
    next: (apidata: any) => {
      this.userdata = apidata;
      this.tableItem$ = apidata;
      this.total$ = apidata;
      this.usersLoading = false;
    },
    error: e => {
      this.usersLoading = false;
      if (!this.userdata) { this.usersFailed = pageError(e); }
    },
  })
}
// ---- per-user access exceptions ("Access" dialog) -------------------------------------------

accessUser: UserAccessDetail | null = null;
accessGroups: { name: string; items: PermissionInfo[] }[] = [];
/** key -> what this user gets: 'role' (whatever the role says), 'all', 'own' or 'none' (denied). */
accessChoice: Record<string, string> = {};
accessSaving = false;

openAccess(item, content) {
  this.accessUser = null;
  this.userAccess.get(item.userId).subscribe(detail => {
    const byGroup = new Map<string, PermissionInfo[]>();
    for (const p of detail.catalog) {
      byGroup.set(p.group, [...(byGroup.get(p.group) ?? []), p]);
    }
    this.accessGroups = [...byGroup.entries()].map(([name, items]) => ({ name, items }));
    this.accessChoice = {};
    for (const o of detail.overrides) {
      this.accessChoice[o.key] = o.scope;
    }
    this.accessUser = detail;
    this.modalService.open(content, { size: 'lg', watchInputs: true });
  });
}

/** What the role alone gives for a permission, as short text. */
roleGives(key: string): string {
  const grant = this.accessUser?.rolePermissions.find(g => g.key === key);
  return grant ? (grant.scope === 'own' ? 'Role: own only' : 'Role: yes') : 'Role: no';
}

overrideCount(): number {
  return Object.values(this.accessChoice).filter(v => v && v !== 'role').length;
}

saveAccess() {
  if (!this.accessUser) {
    return;
  }
  const overrides = Object.entries(this.accessChoice)
    .filter(([, scope]) => scope && scope !== 'role')
    .map(([key, scope]) => ({ key, scope: scope as UserOverride['scope'] }));

  this.accessSaving = true;
  this.userAccess.save(this.accessUser.userId, overrides).subscribe({
    next: () => {
      this.accessSaving = false;
      this.modalService.dismissAll();
      this.toast.success('Success', 'Access updated. It applies on their next request.');
    },
    error: () => {
      this.accessSaving = false;
    },
  });
}

getRoles(){
  this.userservice.getRoles().subscribe(apidata=>{
    this.rolesdata = apidata;
  })
}
add(content){
  this.flag=1;
  this.userForm.reset({ mustChangePassword: true });
  // A new user must have a password.
  this.userForm.controls.password.setValidators([Validators.required, Validators.minLength(8)]);
  this.userForm.controls.password.updateValueAndValidity();
  this.modalService.open(content, { size: 'lg', watchInputs: true })
}
edit(item,content){
this.flag=2;
  // The list never carries a password, so editing must not demand one. Leaving it
  // blank keeps the current password; typing one sets a new password.
  // A password typed while editing must still be long enough.
  this.userForm.controls.password.setValidators(Validators.minLength(8));
  this.userForm.controls.password.updateValueAndValidity();
  this.userForm.controls.userId.setValue(item.userId)
  this.userForm.controls.userName.setValue(item.userName)
  this.userForm.controls.mobileNumber.setValue(item.mobileNumber)
  this.userForm.controls.email.setValue(item.email)
  this.userForm.controls.password.setValue('')
  this.userForm.controls.roleId.setValue(item.roleId)
  this.userForm.controls.mustChangePassword.setValue(true)
  this.originalRoleId = item.roleId;
  menuClosed().then(() => this.modalService.open(content, { size: 'lg', watchInputs: true }));
}
cancel(){
  this.modalService.dismissAll();
}
/** A save is on its way: a second click on Save posted the user twice (a duplicate, or an error over the success). */
saving = false;

postUser(val){
  if (this.saving) { return; }
  // Typed spaces are not part of a name, a phone number or an email address.
  val = { ...val, userName: (val.userName ?? '').trim(), mobileNumber: (val.mobileNumber ?? '').trim(), email: (val.email ?? '').trim() };
  if(this.userForm.invalid){
    this.userForm.markAllAsTouched();
    goToFirstMistake();
    return;
  }
    
  if(this.flag==1){

    const obj ={
      userName:val.userName,
      mobileNumber:val.mobileNumber,
      email:val.email,
      password:val.password,
      mustChangePassword: val.mustChangePassword !== false,
      roleId: parseInt(val.roleId),
      createdBy:this.loginid,
      createdDate:new Date(),
      
    }
    this.saving = true;
    this.userservice.postusers(0,obj).subscribe(apidata=>{
      this.saving = false;
      this.modalService.dismissAll();
      this.userForm.reset();
      this.getusers();
      this.toast.success('Saved', 'The user is added.');
      },
      
      error => {
        this.saving = false;
        // The auth interceptor already shows the server's own explanation (for example "A user with that
        // name or email already exists."), so no second, generic dialog here.
      
      })
  }
  else{
  // Changing someone's role changes what they can do on their next request, so ask first.
  if (this.originalRoleId !== null && parseInt(val.roleId) !== Number(this.originalRoleId)) {
    Swal.fire({
      title: "Change this user's role?",
      text: 'Their access changes immediately, on their next request.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, change it'
    }).then(result => {
      if (result.isConfirmed) {
        this.saveEditedUser(val);
      }
    });
    return;
  }
  this.saveEditedUser(val);
}
}

private saveEditedUser(val){
const obj={
      userId:val.userId,
      userName:val.userName,
      mobileNumber:val.mobileNumber,
      email:val.email,
      password:val.password,
      // only used when a password is typed: the person then chooses their own at sign-in
      mustChangePassword: !!val.password && val.mustChangePassword !== false,
      roleId:parseInt(val.roleId),
      createdBy:val.createdBy,
      createdDate:val.createdDate,
      modifiedBy:this.loginid,
      modifiedDate:new Date(),
}

this.saving = true;
this.userservice.postusers(val.userId,obj).subscribe(apidata=>{
  this.saving = false;
  this.modalService.dismissAll();
      this.userForm.reset();
      this.getusers();
      this.toast.success('Saved', 'The user is updated.');

},

error => {
        this.saving = false;
        // The auth interceptor already shows the server's own explanation (for example "A user with that
        // name or email already exists."), so no second, generic dialog here.
})
}

showPassword(){
  this.show = !this.show
}

// ---- switching an account off or on, and handing over a leaver's bookings ----------------------------------------

/** True while the account is locked after too many wrong passwords. */
isLocked(item: any): boolean {
  return !!item?.lockedUntil && new Date(item.lockedUntil).getTime() > Date.now();
}

switchOff(item: any) {
  menuClosed().then(() => Swal.fire({
    titleText: `Switch off ${item.userName}?`,
    text: 'They will not be able to sign in, and any session they have ends. Everything they did stays on record, and you can switch them on again.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Switch off',
    cancelButtonText: 'Keep them on',
    focusCancel: true,   // Enter held down on the menu item must not answer yes
    customClass: { confirmButton: 'ui-swal-danger' },
  })).then(result => {
    if (!result.isConfirmed) return;
    // A refusal (they still have open work to hand over, GAP-09, or they are the last person who can manage roles) is shown by the interceptor in the API's words.
    this.userservice.deactivate(item.userId).subscribe(() => {
      this.getusers();
      this.toast.success('Switched off', `${item.userName} can no longer sign in.`);
    });
  });
}

/** For a lost phone with no recovery code left: they sign in with the password alone until they set it up again. */
twoFactorOff(item: any) {
  menuClosed().then(() => Swal.fire({
    titleText: `Switch off two-step sign-in for ${item.userName}?`,
    text: 'Do this only when they have lost the phone with their authenticator app. They will sign in with their password alone until they set it up again in My details.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Switch it off',
    cancelButtonText: 'Keep it on',
    focusCancel: true,
    customClass: { confirmButton: 'ui-swal-danger' },
  })).then(result => {
    if (!result.isConfirmed) return;
    this.userservice.twoFactorOff(item.userId).subscribe(() => {
      this.getusers();
      this.toast.success('Two-step sign-in off', `${item.userName} can sign in with the password alone.`);
    });
  });
}

switchOn(item: any) {
  this.userservice.activate(item.userId).subscribe(() => {
    this.getusers();
    this.toast.success('Switched on', `${item.userName} can sign in again.`);
  });
}

/** Someone who asks for help after too many wrong passwords need not wait, or get a new password (LOGIN-04). */
unlock(item: any) {
  this.userservice.unlock(item.userId).subscribe(() => {
    this.getusers();
    this.toast.success('Unlocked', `${item.userName} can try to sign in again now.`);
  });
}

handoverUser: any = null;
handoverTo: number | null = null;
handoverSaving = false;

/** Who can take this person's open work, and what it asks them to see; null until the answer arrives. */
handoverChoices: HandoverChoices | null = null;
/** One answer at a time: the list is for one person, and the window may have been opened for another since. */
private readonly choices = new Latest();

/**
 * People who can take the work over. Everyone switched on was offered, and the API then refused anyone whose role cannot see
 * bookings (review A11). Now the API says who can take what this person has: floor staff can take over floor staff's tasks.
 */
get handoverTargets(): any[] {
  const can = new Set(this.handoverChoices?.people.map(p => p.userId));
  return (this.userdata ?? []).filter((u: any) => can.has(u.userId));
}

/** "Only people who can see bookings and Day operations are listed.", or '' when the work asks for nothing. */
get handoverNeeds(): string {
  const sees = this.handoverChoices?.sees ?? [];
  return sees.length ? `Only people who can see ${listed(sees)} are listed.` : '';
}

openHandover(item: any, dialog: any) {
  this.handoverUser = item;
  this.handoverTo = null;
  this.handoverSaving = false;
  this.handoverChoices = null;
  this.choices.run(this.userservice.handoverChoices(item.userId), {
    next: choices => { this.handoverChoices = choices; },
    error: () => { this.handoverChoices = { people: [], sees: [] }; },
  });
  menuClosed().then(() => this.modalService.open(dialog, { size: 'md', watchInputs: true }));
}

saveHandover() {
  if (!this.handoverUser || this.handoverTo == null) return;
  this.handoverSaving = true;
  const to = this.handoverTargets.find(u => u.userId === Number(this.handoverTo));
  this.userservice.handover(this.handoverUser.userId, Number(this.handoverTo)).subscribe({
    next: r => {
      this.handoverSaving = false;
      this.modalService.dismissAll();
      this.toast.success('Handed over', handoverText(r, to?.userName ?? 'them'));
    },
    error: () => { this.handoverSaving = false; },
  });
}


delete(val){
  menuClosed().then(() => Swal.fire({
    titleText: `Delete ${val.userName}?`,
    text: "Deleting removes the account for good. To keep their history, switch them off instead.",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Delete for good',
    cancelButtonText: 'Keep them',
    focusCancel: true,
    customClass: { confirmButton: 'ui-swal-danger' },
   })).then((result) => {
    if (result.isConfirmed) {
    this.userservice.dleleteusers(val.userId,val).subscribe(apidata=>{
      this.getusers();
      this.toast.success('Deleted', `${val.userName} is deleted.`);
    },

    error => {
            // The auth interceptor already shows the server's own explanation (for example "A user with that
        // name or email already exists."), so no second, generic dialog here.
    })
      
    }
   });
   
}

}

/**
 * What a hand-over moved, in words: only what there was (GAP-09 added tasks and run-of-show lines, which used to stay with the leaver).
 * "2 bookings, 1 follow-up and 3 tasks moved to Asha." or "There was no open work to move to Asha."
 */
export function handoverText(moved: { bookings?: number; followUps?: number; tasks?: number; runOfShowLines?: number } | null | undefined, to: string): string {
  const count = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
  const parts = [
    count(moved?.bookings, 'booking', 'bookings'),
    count(moved?.followUps, 'follow-up', 'follow-ups'),
    count(moved?.tasks, 'task', 'tasks'),
    count(moved?.runOfShowLines, 'run-of-show line', 'run-of-show lines'),
  ].filter((part): part is string => part !== null);
  if (!parts.length) {
    return `There was no open work to move to ${to}.`;
  }
  return `${listed(parts)} moved to ${to}.`;
}

/** "a", "a and b", "a, b and c". */
function listed(parts: string[]): string {
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
