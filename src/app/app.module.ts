import { BrowserModule } from '@angular/platform-browser';
import { LOCALE_ID, NgModule, inject, provideAppInitializer } from '@angular/core';
import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import localeEnIn from '@angular/common/locales/en-IN';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { AuthInterceptor } from './shared/interceptors/auth.interceptor';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { SharedModule } from "./shared/shared.module";
import { AppRoutingModule } from './app-routing.module';
// // for HttpClient import:
import { LoadingBarHttpClientModule } from '@ngx-loading-bar/http-client';
// // for Router import:
import { LoadingBarRouterModule } from '@ngx-loading-bar/router';
// // for Core import:
import { LoadingBarModule } from '@ngx-loading-bar/core';

import { AdminGuard } from './shared/guard/admin.guard';
import { PermissionService } from './shared/services/permission.service';

import { AppComponent } from './app.component';
import { LoginComponent } from './auth/login/login.component';
import { PortalComponent } from './components/portal/portal.component';
import { PublicEnquiryComponent } from './components/public-enquiry/public-enquiry.component';

import { OVERLAY_DEFAULT_CONFIG, OverlayModule } from '@angular/cdk/overlay';

@NgModule({ declarations: [
        AppComponent,
        LoginComponent,
        PublicEnquiryComponent,
        PortalComponent,
    ],
    bootstrap: [AppComponent], imports: [BrowserModule,
        FormsModule,
        ReactiveFormsModule,
        BrowserAnimationsModule,
        OverlayModule,
        SharedModule,
        AppRoutingModule,
        // for HttpClient use:
        LoadingBarHttpClientModule,
        // for Router use:
        LoadingBarRouterModule,
        // for Core use:
        LoadingBarModule], providers: [
        AdminGuard,
        // Amounts as people in India read them (1,18,000.00) in every number pipe, and one date format (05 Dec 2026) where a
        // template gives none (backlog T17). Templates that give a format use 'dd MMM yyyy' / 'dd MMM yyyy, h:mm a'.
        { provide: LOCALE_ID, useValue: 'en-IN' },
        // Angular CDK 22 draws dialogs and menus in the browser's top layer by default, above everything, so a confirmation or the
        // error pop-up (SweetAlert) opened while a dialog was open sat underneath it and could not be clicked. Overlays stay in
        // the ordinary layer, below the pop-ups, as before the upgrade.
        { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } },
        { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { dateFormat: 'dd MMM yyyy' } },
        // Ask the API what the signed-in user may do before the first screen is drawn.
        provideAppInitializer(() => inject(PermissionService).load()),
        // Attaches the bearer token to API calls and signs out on 401.
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideTranslateService({
            loader: provideTranslateHttpLoader({ prefix: './assets/i18n/', suffix: '.json' })
        })
    ] })
export class AppModule { }

registerLocaleData(localeEnIn, 'en-IN');
