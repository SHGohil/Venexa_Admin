import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, inject } from '@angular/core';
import { ModalService, ModalRef } from 'src/app/shared/services/modal.service';
import Swal from 'sweetalert2';
import { PermissionGrant, PermissionInfo, RoleSummary, RoleTemplate, RolesService } from 'src/app/shared/services/roles.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';

interface PermissionGroup {
  name: string;
  items: PermissionInfo[];
}

/** The role being created or edited. `grants` holds a scope for each ticked permission. */
interface RoleDraft {
  id: number | null;
  roleName: string;
  description: string;
  isSystem: boolean;
  grants: Record<string, 'all' | 'own'>;
}

/**
 * Roles and what each may do. An admin builds a role here by ticking permissions; the change applies to
 * the people holding that role on their very next request, with no sign-out and no deploy.
 */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { menuClosed } from 'src/app/shared/utils/menu-closed';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-roles',
  templateUrl: './roles.component.html',
  styleUrls: ['./roles.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class RolesComponent implements OnInit {
  private api = inject(RolesService);
  private modalService = inject(ModalService);
  private toast = inject(ToastService);
  private permissions = inject(PermissionService);

  /** Page of the roles on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  roles: RoleSummary[] = [];
  groups: PermissionGroup[] = [];
  loading = true;
  /** The list could not be loaded: said as such, not as an empty table. */
  failed = '';
  saving = false;
  draft: RoleDraft = this.blankDraft();
  private modalRef?: ModalRef;

  /** The standard roles (backlog T23): made in one step for a new venue, or used to fill a role's ticks in the editor. */
  templates: RoleTemplate[] = [];
  /** Which templates are ticked in the "Add standard roles" dialog. */
  chosen: Record<string, boolean> = {};
  creatingStandard = false;
  /** The template the editor's ticks were last filled from, shown until something is changed by hand. */
  startedFrom: string | null = null;

  ngOnInit(): void {
    this.loadRoles();
    this.loadTemplates();
    this.api.catalog().subscribe(catalog => {
      const byGroup = new Map<string, PermissionInfo[]>();
      for (const permission of catalog) {
        byGroup.set(permission.group, [...(byGroup.get(permission.group) ?? []), permission]);
      }
      this.groups = [...byGroup.entries()].map(([name, items]) => ({ name, items }));
    });
  }

  private blankDraft(): RoleDraft {
    return { id: null, roleName: '', description: '', isSystem: false, grants: {} };
  }

  loadRoles(): void {
    this.loading = true;
    this.failed = '';
    this.api.list().subscribe({
      next: roles => {
        this.roles = roles;
        this.loading = false;
      },
      error: e => { this.loading = false; this.failed = pageError(e); },
    });
  }

  private loadTemplates(): void {
    this.api.templates().subscribe({ next: t => (this.templates = t), error: () => (this.templates = []) });
  }

  /** Opens the dialog that makes the standard roles not yet present, all ticked to start with. */
  openStandard(content: TemplateRef<unknown>): void {
    this.chosen = Object.fromEntries(this.templates.map(t => [t.key, !t.roleExists]));
    this.modalRef = this.modalService.open(content, { size: 'lg' });
  }

  get chosenCount(): number {
    return this.templates.filter(t => !t.roleExists && this.chosen[t.key]).length;
  }

  createStandard(): void {
    const keys = this.templates.filter(t => !t.roleExists && this.chosen[t.key]).map(t => t.key);
    if (!keys.length || this.creatingStandard) return;
    this.creatingStandard = true;
    this.api.createFromTemplates(keys).subscribe({
      next: r => {
        this.creatingStandard = false;
        this.modalRef?.close();
        this.toast.success('Roles added', r.created.length ? r.created.join(', ') + '. Give people these roles on the Users screen.' : 'They already existed.');
        this.loadRoles();
        this.loadTemplates();
      },
      error: () => (this.creatingStandard = false),
    });
  }

  /** Fills the editor's ticks (and an empty name or description) from a template; nothing is saved until Save. */
  applyTemplate(key: string): void {
    const template = this.templates.find(t => t.key === key);
    if (!template || this.draft.isSystem) return;
    const grants: Record<string, 'all' | 'own'> = {};
    for (const grant of template.permissions) grants[grant.key] = grant.scope;
    this.draft.grants = grants;
    if (!this.draft.roleName.trim()) this.draft.roleName = template.name;
    if (!this.draft.description.trim()) this.draft.description = template.description;
    this.startedFrom = template.name;
  }

  newRole(content: TemplateRef<unknown>): void {
    this.draft = this.blankDraft();
    this.startedFrom = null;
    this.modalRef = this.modalService.open(content, { size: 'lg', watchInputs: true });
  }

  edit(role: RoleSummary, content: TemplateRef<unknown>): void {
    this.api.get(role.rolesId).subscribe(detail => {
      const grants: Record<string, 'all' | 'own'> = {};
      for (const grant of detail.permissions) {
        grants[grant.key] = grant.scope;
      }
      this.startedFrom = null;
      this.draft = {
        id: detail.rolesId,
        roleName: detail.roleName,
        description: detail.description ?? '',
        isSystem: detail.isSystem,
        grants,
      };
      this.modalRef = this.modalService.open(content, { size: 'lg', watchInputs: true });
    });
  }

  isGranted(key: string): boolean {
    return key in this.draft.grants;
  }

  toggle(permission: PermissionInfo, checked: boolean): void {
    if (this.draft.isSystem) {
      return;
    }
    if (checked) {
      this.draft.grants[permission.key] = 'all';
    } else {
      delete this.draft.grants[permission.key];
    }
    this.startedFrom = null;
  }

  setScope(permission: PermissionInfo, scope: string): void {
    if (!this.draft.isSystem && this.isGranted(permission.key)) {
      this.draft.grants[permission.key] = scope === 'own' ? 'own' : 'all';
    }
  }

  /** How many permissions a role holds, for the list. */
  /** How many of a group's permissions the role holds, for the group's heading. */
  groupCount(items: { key: string }[]): number { return items.filter(p => this.isGranted(p.key)).length; }

  grantCount(): number {
    return Object.keys(this.draft.grants).length;
  }

  save(): void {
    const name = this.draft.roleName.trim();
    if (!name) {
      return;
    }

    const permissions: PermissionGrant[] = Object.entries(this.draft.grants).map(([key, scope]) => ({ key, scope }));
    const description = this.draft.description.trim() || null;
    this.saving = true;

    const finish = (message: string) => {
      this.saving = false;
      this.modalRef?.close();
      this.toast.success('Success', message);
      this.loadRoles();
      // The signed-in admin's own role may have changed, so refresh what this screen's menu shows.
      this.permissions.load();
    };
    const fail = () => (this.saving = false); // the interceptor already told the user why

    if (this.draft.id === null) {
      this.api.create({ roleName: name, description: description ?? undefined, permissions }).subscribe({
        next: () => finish('Role created'),
        error: fail,
      });
      return;
    }

    const id = this.draft.id;
    this.api.update(id, { roleName: name, description }).subscribe({
      next: () => {
        if (this.draft.isSystem) {
          finish('Role updated');
          return;
        }
        this.api.setPermissions(id, permissions).subscribe({ next: () => finish('Role updated'), error: fail });
      },
      error: fail,
    });
  }

  delete(role: RoleSummary): void {
    menuClosed().then(() => Swal.fire({
      titleText: `Delete the ${role.roleName} role?`,
      text: `"${role.roleName}" and its permissions will be removed. A role that people still hold cannot be deleted.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete the role',
      cancelButtonText: 'Keep it',
      focusCancel: true,   // Enter held down on the menu item must not answer yes
      customClass: { confirmButton: 'ui-swal-danger' },
    })).then(result => {
      if (result.isConfirmed) {
        // A role that people still hold, or the built-in one, is refused with a clear message.
        this.api.delete(role.rolesId).subscribe(() => {
          this.toast.success('Deleted', `The ${role.roleName} role is deleted.`);
          this.loadRoles();
        });
      }
    });
  }
}
