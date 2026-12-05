import { Routes } from "@angular/router";

// The staff screens sit at the top level (#/dashboard, #/calendar, ...): what each person may open comes from their
// role's permissions (PermissionGuard and the API), not from the address. Settings keep their own /settings prefix and
// are matched first so the empty-path screens below never swallow them. Old #/admin/... addresses are redirected in
// app-routing.module.ts.
export const content: Routes = [
  {
    path: "settings",
    loadChildren: () => import("../../components/apps/admin/usermodule/usermodule-routing.module").then((m) => m.UsermoduleRoutingModule),
  },
  {
    path: "",
    loadChildren: () => import("../../components/apps/admin/admin.module").then((m) => m.AdminModule),
  },
];
