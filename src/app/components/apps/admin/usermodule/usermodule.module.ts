import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import { NgSelectModule } from '@ng-select/ng-select';
import { SharedModule } from 'src/app/shared/shared.module';
import { ChangerequestComponent } from './changerequest/changerequest.component';
import { SpecialdatesComponent } from './specialdates/specialdates.component';
import { UsersComponent } from './users/users.component';
import { RolesComponent } from './roles/roles.component';
import { AuditComponent } from './audit/audit.component';
import { BusinessSettingsComponent } from './business-settings/business-settings.component';
import { RateCardComponent } from './rate-card/rate-card.component';
import { PricingComponent } from './pricing/pricing.component';
import { MasterDataComponent } from './master-data/master-data.component';
import { DocumentsSettingsComponent } from './documents-settings/documents-settings.component';
import { AssistantSettingsComponent } from './assistant-settings/assistant-settings.component';
import { ChecklistSettingsComponent } from './checklist-settings/checklist-settings.component';
import { SettingsNavComponent } from './settings-nav/settings-nav.component';
import { SettingsHomeComponent } from './settings-home/settings-home.component';
import { AccountingSettingsComponent } from './accounting-settings/accounting-settings.component';
import { RoomsComponent } from './rooms/rooms.component';
import { PortalSettingsComponent } from './portal-settings/portal-settings.component';
import { CancellationSettingsComponent } from './cancellation-settings/cancellation-settings.component';
import { AutomationSettingsComponent } from './automation-settings/automation-settings.component';
import { PrivacySettingsComponent } from './privacy-settings/privacy-settings.component';
import { DataImportComponent } from './data-import/data-import.component';
import { SetupChecklistComponent } from './setup-checklist/setup-checklist.component';
import { PublicEnquirySettingsComponent } from './public-enquiry-settings/public-enquiry-settings.component';

/**
 * The /settings/* screens (routed by UsermoduleRoutingModule, loaded only for /settings). Until R-33 (07 Dec 2026) this module
 * declared every staff screen and was loaded on every page; the other screens now live in the area modules beside it
 * (bookings-, sales-, operations-, finance-, insights-area.module.ts) and BookingCommonModule.
 */
@NgModule({
  declarations: [ChangerequestComponent, SpecialdatesComponent, UsersComponent, RolesComponent, AuditComponent, BusinessSettingsComponent, RateCardComponent, PricingComponent, MasterDataComponent, DocumentsSettingsComponent, AssistantSettingsComponent, ChecklistSettingsComponent, SettingsNavComponent, SettingsHomeComponent, AccountingSettingsComponent, RoomsComponent, PortalSettingsComponent, CancellationSettingsComponent, AutomationSettingsComponent, PrivacySettingsComponent, DataImportComponent, SetupChecklistComponent, PublicEnquirySettingsComponent],
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule, CdkMenuModule, NgSelectModule, SharedModule],
})
export class UsermoduleModule {}
