import { enableProdMode, provideZoneChangeDetection } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { loadRuntimeConfig } from './app/shared/utils/runtime-config';

if (environment.production) {
  enableProdMode();
}

// The API address and support contact can be set per deployment in assets/config.json (see runtime-config.ts), read before
// anything starts so every service sees the final values.
loadRuntimeConfig(environment)
  .then(() => platformBrowserDynamic().bootstrapModule(AppModule, { applicationProviders: [provideZoneChangeDetection()], }))
  .catch(err => console.error(err));
