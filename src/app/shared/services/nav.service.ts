import { Injectable, OnDestroy, inject } from "@angular/core";
import { Subject, BehaviorSubject, fromEvent } from "rxjs";
import { takeUntil, debounceTime, filter } from "rxjs/operators";
import { NavigationEnd, Router } from "@angular/router";
import { PermissionService } from "./permission.service";
import { SETTINGS_PERMISSIONS } from "../../components/apps/admin/usermodule/settings-nav/settings-groups";

// Menu
export interface Menu {
  headTitle1?: string;
  headTitle2?: string;
  path?: string;
  title?: string;
  icon?: string;
  type?: string;
  badgeType?: string;
  badgeValue?: string;
  active?: boolean;
  bookmark?: boolean;
  children?: Menu[];
  /** Permission the signed-in user needs to see this item (see PermissionService). No value = everyone. */
  permission?: string;
  /** Shown to anyone holding at least one of these (the settings overview). */
  anyPermission?: string[];
  /** Further permissions the page's data needs besides `permission`; the item is shown only with all of them (CON-4, CON-5). */
  alsoPermission?: string[];
}

@Injectable({
  providedIn: "root",
})
export class NavService implements OnDestroy {
  private router = inject(Router);
  private permissions = inject(PermissionService);



  
  private unsubscriber: Subject<any> = new Subject();
  public screenWidth: BehaviorSubject<number> = new BehaviorSubject(window.innerWidth);

  // Search Box
  public search: boolean = false;

  // Language
  public language: boolean = false;

  // Mega Menu
  public megaMenu: boolean = false;
  public levelMenu: boolean = false;
  public megaMenuColapse: boolean = window.innerWidth < 1199 ? true : false;

  // Collapse Sidebar - true means collapsed/hidden. The resize handler and
  // the mobile route-change handler below both set this to true to mean
  // "closed", so the initial value has to agree: closed on mobile, open on
  // desktop. (It didn't before - this was backwards, defaulting desktop to
  // collapsed and mobile to open - until the sidebar collapse toggle was
  // actually wired up to CSS and the inconsistency became visible.)
  /** Desktop ≥1280: full sidebar. 992–1279 (tablet / small laptop): the icon rail, so navigation does not crowd the page.
   *  Below 992: the drawer, closed. */
  public collapseSidebar: boolean = window.innerWidth < 1280;

  // For Horizontal Layout Mobile
  public horizontal: boolean = window.innerWidth < 991 ? false : true;

  // Full screen
  public fullScreen: boolean = false;
  roleid: any;

  constructor() {
    this.setScreenWidth(window.innerWidth);
    fromEvent(window, "resize")
      .pipe(debounceTime(1000), takeUntil(this.unsubscriber))
      .subscribe((evt: any) => {
        this.setScreenWidth(evt.target.innerWidth);
        if (evt.target.innerWidth < 991) {
          this.collapseSidebar = true;
          this.megaMenu = false;
          this.levelMenu = false;
        }
        if (evt.target.innerWidth < 1199) {
          this.megaMenuColapse = true;
        }
      });
    this.items = new BehaviorSubject<Menu[]>(this.buildMenu());
    this.followPermissions();
    // On a phone the drawer closes once a page is chosen. Checked at each navigation (it used to be decided once at
    // start-up, so a window narrowed after loading kept its drawer open over the new page).
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.unsubscriber)).subscribe(() => {
      if (window.innerWidth < 992) {
        this.collapseSidebar = true;
        this.megaMenu = false;
        this.levelMenu = false;
      }
    });

  
  }

  /** Called from the constructor: keeps the menu in step with the user's permissions. */
  private followPermissions(): void {
    this.permissions.changes$
      .pipe(takeUntil(this.unsubscriber))
      .subscribe(() => this.items.next(this.buildMenu()));
  }

  ngOnDestroy() {
    // this.unsubscriber.next();
    this.unsubscriber.complete();
  }

  private setScreenWidth(width: number): void {
    this.screenWidth.next(width);
  }



  // The whole menu, once. Each item names the permission it needs, and the menu a person sees is
  // this list filtered by what their role allows (from GET /api/me). There are no per-role copies,
  // so a role built on the Roles screen gets the right menu with no code change.
  //
  // Group headings carry no permission: they are shown only while at least one item under them is.
  private readonly allMenuItems: Menu[] = [
    // Titles: one name for a page, here, in its heading, in the browser tab (the route's title) and in every text that names it. A
    // capital for the first word only, and "and" in full (UI-40, 24 Dec 2026).
    // Phase 04 information architecture: grouped by what a venue team is doing (selling, holding dates, running the day,
    // collecting money, reading the numbers, setting up, administering). Every item keeps its path, title and permission.
    { path: "/dashboard", title: "Dashboard", icon: "home", type: "link", active: true, permission: "dashboard.view" },
    { headTitle1: "Sales" },
    { path: "/daily-query", title: "New enquiry", icon: "edit", type: "link", permission: "events.create" },
    { path: "/daily-report", title: "Daily report", icon: "bar-chart", type: "link", permission: "reports.view", alsoPermission: ["events.view"] },
    { path: "/follow-ups", title: "Follow-ups", icon: "phone", type: "link", permission: "followups.view" },
    { path: "/customers", title: "Customers", icon: "users", type: "link", permission: "customers.view" },
    { path: "/assistant", title: "Assistant", icon: "star", type: "link", permission: "assist.use" },
    { path: "/messages", title: "Messages", icon: "message", type: "link", permission: "messages.view" },
    { headTitle1: "Bookings" },
    { path: "/calendar", title: "Calendar", icon: "calender", type: "link", permission: "calendar.view" },
    { path: "/confirmed-events", title: "Confirmed events", icon: "check-circle", type: "link", permission: "events.view" },
    { path: "/settings/approvals", title: "Change requests", icon: "git-pull", type: "link", permission: "changerequests.view" },
    { headTitle1: "Event operations" },
    { path: "/todays-events", title: "Today's events", icon: "sun", type: "link", permission: "reports.view" },
    { path: "/operations", title: "Day operations", icon: "activity", type: "link", permission: "operations.view" },
    { path: "/function-sheets", title: "Function sheets", icon: "clipboard", type: "link", permission: "functionsheets.view" },
    { headTitle1: "Finance" },
    { path: "/quotes", title: "Quotes", icon: "file", type: "link", permission: "quotes.view" },
    { path: "/invoices", title: "Invoices", icon: "receipt", type: "link", permission: "invoices.view" },
    { path: "/payments", title: "Payments", icon: "wallet", type: "link", permission: "payments.view" },
    { path: "/payments/received", title: "Money received", icon: "list", type: "link", permission: "payments.view" },
    { path: "/credit-notes", title: "Credit notes", icon: "percent", type: "link", permission: "invoices.view" },
    { path: "/cancellations", title: "Cancellations", icon: "x-circle", type: "link", permission: "reports.view" },
    { path: "/accounting", title: "Accounts export", icon: "book", type: "link", permission: "accounting.export" },
    { path: "/vendors", title: "Vendors and costs", icon: "truck", type: "link", permission: "vendors.view" },
    { headTitle1: "Insights" },
    { path: "/insights", title: "Business reports", icon: "trending", type: "link", permission: "reports.view" },
    { path: "/notification", title: "Notifications", icon: "bell", type: "link", permission: "notifications.view" },
    // In the order a new venue sets things up (the setup checklist's order), the checklist itself first.
    { headTitle1: "Settings" },
    { path: "/settings", title: "All settings", icon: "grid", type: "link", anyPermission: SETTINGS_PERMISSIONS },
    { path: "/settings/setup", title: "Getting set up", icon: "list-check", type: "link", permission: "settings.manage" },
    { path: "/settings/business", title: "Business profile", icon: "briefcase", type: "link", permission: "settings.manage" },
    { path: "/settings/master-data", title: "Master data", icon: "database", type: "link", permission: "lookups.manage" },
    { path: "/settings/rooms", title: "Rooms", icon: "layers", type: "link", permission: "lookups.manage" },
    { path: "/settings/rate-card", title: "Rate card", icon: "tag", type: "link", permission: "quotes.view" },
    { path: "/settings/pricing", title: "Packages and seasons", icon: "package", type: "link", permission: "quotes.view" },
    { path: "/settings/cancellation", title: "Cancellation policy", icon: "percent", type: "link", permission: "settings.manage" },
    { path: "/settings/privacy", title: "Privacy", icon: "lock", type: "link", permission: "settings.manage" },
    { path: "/settings/import", title: "Import from Excel", icon: "upload", type: "link", permission: "settings.manage" },
    { path: "/settings/portal", title: "Customer portal", icon: "globe", type: "link", permission: "settings.manage" },
    { path: "/settings/documents", title: "Documents and email", icon: "mail", type: "link", permission: "settings.manage" },
    { path: "/settings/public-enquiry", title: "Website enquiries", icon: "monitor", type: "link", permission: "settings.manage" },
    { path: "/settings/automations", title: "Automations", icon: "zap", type: "link", permission: "settings.manage" },
    { path: "/settings/accounting", title: "Accounting and calendar", icon: "link", type: "link", permission: "settings.manage" },
    { path: "/settings/checklist", title: "Standard checklist", icon: "list", type: "link", permission: "operations.view" },
    { path: "/settings/assistant", title: "Assistant settings", icon: "sliders", type: "link", permission: "settings.manage" },
    { path: "/settings/specials", title: "Special dates", icon: "gift", type: "link", permission: "specialdates.view", alsoPermission: ["calendar.view"] },
    { headTitle1: "Administration" },
    { path: "/settings/users", title: "Users", icon: "user", type: "link", permission: "users.view" },
    { path: "/settings/roles", title: "Roles", icon: "shield", type: "link", permission: "roles.manage" },
    { path: "/settings/audit", title: "Access log", icon: "eye", type: "link", permission: "audit.view" },
  ];

  /** The menu item a page belongs to: the longest address that fits, so /payments/received is "Money received" and not "Payments" as well. */
  itemFor(url: string): Menu | undefined {
    const page = url.split(/[?#]/)[0];
    return (this.items.value ?? [])
      .filter(i => i.path && (page === i.path || page.startsWith(i.path + '/')))
      .sort((a, b) => b.path!.length - a.path!.length)[0];
  }

  /** The items the signed-in user may see, with headings dropped when nothing under them is visible. */
  private buildMenu(): Menu[] {
    const visible: Menu[] = [];
    for (const item of this.allMenuItems) {
      const allowed = (item.anyPermission ? item.anyPermission.some(p => this.permissions.has(p))
        : !item.permission || this.permissions.has(item.permission))
        && (item.alsoPermission ?? []).every(p => this.permissions.has(p));
      if (item.headTitle1 || allowed) {
        visible.push(item);
      }
    }

    return visible.filter((item, index) => {
      if (!item.headTitle1) {
        return true;
      }
      const next = visible[index + 1];
      return next !== undefined && !next.headTitle1;
    });
  }

  items: BehaviorSubject<Menu[]>;

}
