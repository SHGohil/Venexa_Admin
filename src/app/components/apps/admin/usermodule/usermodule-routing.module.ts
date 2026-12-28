import { unsavedChangesGuard } from 'src/app/shared/guard/unsaved-changes.guard';
import { NgModule } from '@angular/core';
import { PermissionGuard } from '../../../../shared/guard/permission.guard';
import { RouterModule, Routes } from '@angular/router';
import { UsermoduleModule } from './usermodule.module';
import { UsersComponent } from './users/users.component';
import { ChangerequestComponent } from './changerequest/changerequest.component';
import { SpecialdatesComponent } from './specialdates/specialdates.component';
import { RolesComponent } from './roles/roles.component';
import { AuditComponent } from './audit/audit.component';
import { BusinessSettingsComponent } from './business-settings/business-settings.component';
import { RoomsComponent } from './rooms/rooms.component';
import { AccountingSettingsComponent } from './accounting-settings/accounting-settings.component';
import { DocumentsSettingsComponent } from './documents-settings/documents-settings.component';
import { AssistantSettingsComponent } from './assistant-settings/assistant-settings.component';
import { ChecklistSettingsComponent } from './checklist-settings/checklist-settings.component';
import { PortalSettingsComponent } from './portal-settings/portal-settings.component';
import { AutomationSettingsComponent } from './automation-settings/automation-settings.component';
import { CancellationSettingsComponent } from './cancellation-settings/cancellation-settings.component';
import { PrivacySettingsComponent } from './privacy-settings/privacy-settings.component';
import { DataImportComponent } from './data-import/data-import.component';
import { SetupChecklistComponent } from './setup-checklist/setup-checklist.component';
import { PublicEnquirySettingsComponent } from './public-enquiry-settings/public-enquiry-settings.component';
import { RateCardComponent } from './rate-card/rate-card.component';
import { PricingComponent } from './pricing/pricing.component';
import { MasterDataComponent } from './master-data/master-data.component';

/**
 * Routing for the /settings/* screens, split out of UsermoduleModule itself.
 *
 * UsermoduleModule is also imported directly (not via the router) by
 * AdminModule, which needs its components to embed inside the dashboard
 * (app-addquery, app-todaysevents, etc.) but has nothing to do with these
 * routes. When UsermoduleModule called RouterModule.forChild(routes) itself,
 * that registration ran twice - once as the lazy chunk for "settings", once
 * as part of the "admin" chunk pulling it in as a plain import - registering
 * users/approvals/specials under both parents. That duplicate
 * registration was the cause of navigating between /settings/* screens not
 * reliably tearing down the previous route's component (confirmed: both
 * would render into the outlet at once).
 *
 * Keeping the routing here, loaded only via routes.ts's "settings" entry,
 * means it's registered exactly once.
 */
import { SettingsHomeComponent } from './settings-home/settings-home.component';
import { SETTINGS_PERMISSIONS } from './settings-nav/settings-groups';

const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'All settings · TithiBook', component: SettingsHomeComponent, canActivate: [PermissionGuard], data: { permission: SETTINGS_PERMISSIONS } },
  // Each screen names the permission it needs; PermissionGuard sends anyone without it to the dashboard.
  { path: 'users', title: 'Users · TithiBook', component: UsersComponent, canActivate: [PermissionGuard], data: { permission: 'users.view' } },
  { path: 'roles', title: 'Roles · TithiBook', component: RolesComponent, canActivate: [PermissionGuard], data: { permission: 'roles.manage' } },
  { path: 'business', title: 'Business profile · TithiBook', component: BusinessSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'rate-card', title: 'Rate card · TithiBook', component: RateCardComponent, canActivate: [PermissionGuard], data: { permission: 'quotes.view' } },
  { path: 'pricing', title: 'Packages and seasons · TithiBook', component: PricingComponent, canActivate: [PermissionGuard], data: { permission: 'quotes.view' } },
  { path: 'master-data', title: 'Master data · TithiBook', component: MasterDataComponent, canActivate: [PermissionGuard], data: { permission: 'lookups.manage' } },
  { path: 'accounting', title: 'Accounting and calendar · TithiBook', component: AccountingSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'documents', title: 'Documents and email · TithiBook', component: DocumentsSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'assistant', title: 'Assistant settings · TithiBook', component: AssistantSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'checklist', title: 'Standard checklist · TithiBook', component: ChecklistSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'operations.view' } },
  { path: 'portal', title: 'Customer portal · TithiBook', component: PortalSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'automations', title: 'Automations · TithiBook', component: AutomationSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'cancellation', title: 'Cancellation policy · TithiBook', component: CancellationSettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'privacy', title: 'Privacy · TithiBook', component: PrivacySettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'import', title: 'Import from Excel · TithiBook', component: DataImportComponent, canActivate: [PermissionGuard], data: { permission: 'settings.manage' } },
  { path: 'setup', title: 'Getting set up · TithiBook', component: SetupChecklistComponent, canActivate: [PermissionGuard], data: { permission: 'settings.manage' } },
  { path: 'public-enquiry', title: 'Website enquiries · TithiBook', component: PublicEnquirySettingsComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'settings.manage' } },
  { path: 'rooms', title: 'Rooms · TithiBook', component: RoomsComponent, canActivate: [PermissionGuard], data: { permission: 'lookups.manage' } },
  { path: 'audit', title: 'Access log · TithiBook', component: AuditComponent, canActivate: [PermissionGuard], data: { permission: 'audit.view' } },
  { path: 'approvals', title: 'Change requests · TithiBook', component: ChangerequestComponent, canActivate: [PermissionGuard], data: { permission: 'changerequests.view' } },
  { path: 'specials', title: 'Special dates · TithiBook', component: SpecialdatesComponent, canActivate: [PermissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: 'specialdates.view', alsoPermission: ['calendar.view'] } },
];

@NgModule({
  imports: [UsermoduleModule, RouterModule.forChild(routes)],
})
export class UsermoduleRoutingModule {}
