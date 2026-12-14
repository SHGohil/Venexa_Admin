# Handoff: where the work stands (2026-10-31)

> **History, kept for the record (14 Dec 2026).** This was the state at the end of October. Since then: the code is in one GitLab
> repository (`SumitaGohil/venexa`), not GitHub; the staff app has 173 unit tests as well as the e2e suite, and GitLab CI builds,
> lints and tests it; deploying follows `docs/VENEXA_DEPLOYMENT_RUNBOOK.md`. What is left before going live: section 9 of
> `docs/VENEXA-FULL-REVIEW-2026-12-12.md` at the repository root.

Read `CLAUDE.md` first.

## State

- **Everything is on `main` and pushed** (`SHGohil/Venexa_Admin` then; GitLab `SumitaGohil/venexa` since 08 Dec). The app was renamed to **Venexa** and given a
  completely new UI: new theme (`src/assets/ui/theme.css`, light and dark), responsive shell, every screen rewritten,
  new login page, Bootstrap and ng-bootstrap removed, all old theme images/fonts/video deleted. Earlier work on `main`:
  the Angular 20 -> 22 upgrade, the permission-driven menu, guards and Roles screen, session renewal with refresh
  tokens, paged Confirmed Events and row-version-aware edit forms.
- `npx ng build --configuration production` passes. There were no unit tests worth running then; there are 173 now
  (`node scripts/ng.js test --watch=false`), and `npm run build` is the build to use (it writes the version file).
- Checked in a browser on 2026-10-31 against the local API: all 12 routes as an Admin (no console errors, no failed
  API calls, no sideways overflow at 390 px), the permission-limited Sales Manager (menu filtered, `/settings/users`
  and `/settings/roles` redirect to the dashboard, lists limited to their own events), pop-ups, menus and dark mode.
  **Not checked:** a real Save from the edit forms or a real 409 "changed by someone else" (the API tests cover the
  server side), the Excel export (it triggers a download), a real phone, sign-in with a real password.
- **Not deployed anywhere yet.** It needs the current API `main` (`Venexa_API`): the app calls `/api/me`,
  `Login/refresh`, `Login/logout`, the paged `Events/{status}/status`, and the edit forms need the API's `VenueIds` fix
  (without it the venue box opens empty). Deploy the API (and its migrations) first.

## Brand

The visible name is Venexa. The logo is a **placeholder** mark drawn for this project: replace
`src/assets/brand/venexa-mark.svg` and `favicon.svg` with the real logo (the sidebar, login page and browser tab read
them from there). Since 2026-12-08 the code is one GitLab repository, `SumitaGohil/venexa`, checked out at
`E:\WebChipArmor\Projects\Venexa` with `Venexa_Admin/` and `Venexa_API/` folders; `package.json`'s name is unchanged. **The live API address is set per server
in `assets/config.json`** (read at start-up, `src/app/shared/utils/runtime-config.ts`; example in `assets/config.example.json`);
`environment.prod.ts` keeps only a placeholder (`https://api.venexa.example/api`) used when that file is missing.
Once it points at the live server, **never check a production build in a browser with test tokens**; use `ng serve`,
whose environment points at the local API.

## Still to do

1. Write the live API address into `assets/config.json` on the web server, then deploy after the API (see `Venexa_API/HANDOFF.md` for the order and the database checks).
2. (Done 07 Dec 2026, review F9) `xlsx` removed; the two exports use `src/app/shared/utils/xlsx-writer.ts`.
3. (Done 2026-10-31) The app builds with the new `@angular/build:application` builder; output is still `dist/cuba` (`outputPath.browser` is "").
4. Check that the **live** API really enforces sign-in. During testing it appeared to answer a request carrying a made-up
   token (not confirmed). The API in this repo's sibling does enforce it.
5. Optional: components to OnPush and to standalone (the lint warnings; `npm run lint` has no errors since 2026-12-09),
   `strict` back on in `tsconfig.base.json`, Sass `@import` -> `@use`. (Done 2026-12-09: `package.json` is `venexa-admin`, the unused
   ngx-translate setup and carousel options are gone. The Angular project and `dist/cuba` keep the old name, which
   the e2e script and the deploy steps use.)

## Gotchas

- `npm start` and `npm run build` go through `scripts/ng.js`, which raises the Node heap to 8 GB. There is no
  `development` build configuration. The dev server is now Vite-based; it prints `Local: http://localhost:4200/`.
- Port 4200 may be taken by your own dev server (or a leftover of an earlier one: `netstat -ano | findstr :4200`); use
  `node scripts/ng.js serve --port 4300` and add that origin to the API's `Cors:AllowedOrigins`.
- Do not write `package.json` with PowerShell 5.1 `Set-Content -Encoding utf8`: the BOM breaks webpack.
- Pop-ups use `ModalService`, not `NgbModal`; row menus use the CDK menu. See "Styling" in `CLAUDE.md`.
