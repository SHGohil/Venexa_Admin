import { A11Y_DIRECTIVES } from './directives/a11y.directives';
import { CommonModule } from "@angular/common";
import { RouterModule } from "@angular/router";
import { NgModule } from "@angular/core";
import { FormsModule, ReactiveFormsModule } from "@angular/forms";
// import { DragulaModule } from "ng2-dragula";
import { TranslatePipe } from "@ngx-translate/core";
// Components
import { FeatherIconsComponent } from "./components/feather-icons/feather-icons.component";
import { HeaderComponent } from "./components/header/header.component";
import { EmptyStateComponent } from "./components/empty-state/empty-state.component";
import { ContentComponent } from "./components/layout/content/content.component";
import { FullComponent } from "./components/layout/full/full.component";
import { LoaderComponent } from "./components/loader/loader.component";
import { SidebarComponent } from "./components/sidebar/sidebar.component";
import { TapToTopComponent } from "./components/tap-to-top/tap-to-top.component";
// Header Elements Components
import { NotificationComponent } from "./components/header/elements/notification/notification.component";
import { MyAccountComponent } from "./components/header/elements/my-account/my-account.component";
// Directives
import { DisableKeyPressDirective } from "./directives/disable-key-press.directive";
import { OnlyAlphabetsDirective } from "./directives/only-alphabets.directive";
import { OnlyNumbersDirective } from "./directives/only-numbers.directive";
import { ShowOptionsDirective } from "./directives/show-options.directive";
// Services
import { LayoutService } from "./services/layout.service";
import { NavService } from "./services/nav.service";
import { DecimalPipe } from "@angular/common";
import { SvgIconComponent } from "./components/svg-icon/svg-icon.component";
import { StatusBadgeComponent } from "./components/status-badge/status-badge.component";
import { PageHeaderComponent } from "./components/page-header/page-header.component";
import { EventCardCompactComponent } from "./components/event-card-compact/event-card-compact.component";
import { EventCardDetailedComponent } from "./components/event-card-detailed/event-card-detailed.component";
import { EventDetailComponent } from "./components/event-detail/event-detail.component";
import { ToastContainerComponent } from "./components/toast-container/toast-container.component";

@NgModule({
  declarations: [
    HeaderComponent,
    EmptyStateComponent,
    SidebarComponent,
    ContentComponent,
    FeatherIconsComponent,
    FullComponent,
    ShowOptionsDirective,
    DisableKeyPressDirective,
    OnlyAlphabetsDirective,
    OnlyNumbersDirective,
    LoaderComponent,
    TapToTopComponent,
    NotificationComponent,
    MyAccountComponent,
    SvgIconComponent,
    StatusBadgeComponent,
    PageHeaderComponent,
    EventCardCompactComponent,
    EventCardDetailedComponent,
    EventDetailComponent,
    ToastContainerComponent,
    ...A11Y_DIRECTIVES,
  ],
  imports: [
    CommonModule, 
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    // DragulaModule.forRoot(),
    TranslatePipe],
  providers: [NavService, LayoutService, DecimalPipe],
  exports: [FormsModule, ReactiveFormsModule,
    TranslatePipe,
    LoaderComponent, FeatherIconsComponent, TapToTopComponent, DisableKeyPressDirective, OnlyAlphabetsDirective, OnlyNumbersDirective, SvgIconComponent, StatusBadgeComponent, PageHeaderComponent, EmptyStateComponent, EventCardCompactComponent, EventCardDetailedComponent, EventDetailComponent, ToastContainerComponent, ...A11Y_DIRECTIVES],
})
export class SharedModule {}
